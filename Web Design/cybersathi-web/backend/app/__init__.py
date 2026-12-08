
from pathlib import Path

_workspace = Path(__file__).resolve().parents[4] / 'Workplace'
for _directory in (
    'Tanvir/Mini_WAF/source',
    'Tanvir/Ransomware_Alert/source',
    'Tanvir/AES_Data_Protection/source',
    'Nahian/Trusted_WiFi/source',
    'Nahian/Network_Intrusion_Detection/source',
    'Mahmud/Phishing_Link_Check/source',
):
    __path__.append(str(_workspace / _directory))
