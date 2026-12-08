from fastapi import FastAPI
from contextlib import asynccontextmanager
import asyncio
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import JSONResponse

from app.config import get_settings
from app.database import initialize_database
from app.link_check import router as link_router
from app.network_ids import router as ids_router
from app.waf import allow_request, configure_event_database, get_mode, inspect_request, record_events, router as waf_router
from app.wifi_profiles import monitor_once, router as wifi_router
from app.ransomware_monitor import sample_monitor, stop_monitor, router as ransomware_router

settings = get_settings()

@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database(settings.database_path)
    configure_event_database(settings.database_path)
    async def monitor_loop():
        while True:
            await asyncio.to_thread(monitor_once)
            await asyncio.sleep(15)
    monitor_task = asyncio.create_task(monitor_loop())
    async def file_monitor_loop():
        while True:
            await asyncio.to_thread(sample_monitor)
            await asyncio.sleep(2)
    file_monitor_task = asyncio.create_task(file_monitor_loop())
    try:
        yield
    finally:
        monitor_task.cancel()
        file_monitor_task.cancel()
        try:
            await monitor_task
        except asyncio.CancelledError:
            pass
        try:
            await file_monitor_task
        except asyncio.CancelledError:
            pass
        stop_monitor()
        configure_event_database(None)

app = FastAPI(title=settings.app_name, version=settings.version, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Accept", "Content-Type"],
)
app.include_router(link_router)
app.include_router(ids_router)
app.include_router(waf_router)
app.include_router(wifi_router)
app.include_router(ransomware_router)


@app.middleware('http')
async def observe_requests(request, call_next):
    if request.url.path.startswith(('/api/wifi/', '/api/ransomware/', '/api/waf/mode', '/api/ids/')):
        origin = request.headers.get('origin')
        if request.client is None or request.client.host not in ('127.0.0.1', '::1', 'testclient') or request.url.hostname not in ('127.0.0.1', 'localhost', '::1', 'testserver') or (origin and origin not in settings.cors_origins):
            return JSONResponse({'detail': 'Local access only'}, status_code=403)
    body_text = ''
    if request.url.path.startswith('/api/'):
        if not allow_request(request.client.host if request.client else 'unknown'):
            return JSONResponse({'detail': 'Too many requests'}, status_code=429, headers={'Retry-After': '60'})
        if len(request.scope.get('raw_path', b'')) + len(request.scope.get('query_string', b'')) > 8192:
            return JSONResponse({'detail': 'Request URL too long'}, status_code=414)
        if request.method not in ('GET', 'POST', 'OPTIONS'):
            return JSONResponse({'detail': 'Method not allowed'}, status_code=405)
        if request.method == 'POST':
            media_type = request.headers.get('content-type', '').split(';', 1)[0].strip().lower()
            if media_type != 'application/json':
                return JSONResponse({'detail': 'JSON content type required'}, status_code=415)
            try:
                body_size = int(request.headers.get('content-length', ''))
                if body_size < 0:
                    raise ValueError()
            except ValueError:
                return JSONResponse({'detail': 'Valid content length required'}, status_code=411)
            if body_size > 65536:
                return JSONResponse({'detail': 'Request body too large'}, status_code=413)
            raw_body = await request.body()
            if len(raw_body) > 65536:
                return JSONResponse({'detail': 'Request body too large'}, status_code=413)
            body_text = raw_body.decode('utf-8', errors='replace')
    matches = inspect_request(request.url.path, request.url.query, body_text)
    if matches:
        if get_mode() == 'blocking' and request.url.path != '/api/waf/mode':
            record_events(matches, status='blocked')
            return JSONResponse(
                {'detail': 'Blocked by Mini-WAF', 'rules': [m['rule_id'] for m in matches]},
                status_code=403,
            )
        record_events(matches, status='detected')
    response = await call_next(request)
    if request.url.path.startswith(('/api/wifi/', '/api/ransomware/', '/api/waf/mode', '/api/ids/')):
        response.headers['Cache-Control'] = 'no-store'
    return response


@app.get("/api/health")
def health() -> dict[str, str]:
    return {
        "status": "ok",
        "service": "cybersathi-backend",
        "version": settings.version,
    }

