from app.url_features import normalize_for_model


def test_empty_path_is_normalized_and_case_is_preserved_where_needed():
    assert normalize_for_model('HTTPS://Example.COM') == 'https://example.com/'
    assert normalize_for_model('https://example.com') == normalize_for_model('https://example.com/')
    assert normalize_for_model('https://example.com/Case?Token=AbC') == 'https://example.com/Case?Token=AbC'


def test_www_and_other_path_segments_are_not_assumed_equivalent():
    assert normalize_for_model('https://www.example.com') != normalize_for_model('https://example.com')
    assert normalize_for_model('https://example.com/a') != normalize_for_model('https://example.com/a/')
