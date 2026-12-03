"""End-to-end HTTP smoke test for the LAN arena.

Starts two players, plays one full 10-question match (answering choice A),
then leaves. It checks that AI-generated questions are used, the match is
unique within itself, and the generated bank is served by the server.

AI must be enabled on the target server (key configured); this makes one or
two DeepSeek calls. Run from the repo root:

    ARENA_BASE=http://127.0.0.1:4173 python3 tests/arena_http_smoke.py

The room must be empty before starting. The script leaves both players even
when an assertion fails.
"""
import json, os, time
import urllib.error
import urllib.request

BASE = os.environ.get('ARENA_BASE', 'http://127.0.0.1:4173').rstrip('/')


def post(path, payload):
    req = urllib.request.Request(
        BASE + path, data=json.dumps(payload).encode(),
        headers={'Content-Type': 'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode())


def get_json(path):
    with urllib.request.urlopen(BASE + path, timeout=12) as r:
        return json.loads(r.read().decode())


def get_state(pid):
    return get_json('/api/arena/state?id=' + pid)


def main():
    curated = get_json('/assets/data/arena-questions.json')
    curated_q = set(x['q'] for x in curated['questions'])

    a = post('/api/arena/join', {'name': 'AI甲'})
    b = post('/api/arena/join', {'name': 'AI乙'})
    assert a.get('ok') and b.get('ok'), (a, b)
    pa, pb = a['id'], b['id']
    print('joined', pa, pb, 'bank', a['state'].get('bankSize'))
    try:
        post('/api/arena/action', {'id': pa, 'type': 'ready'})
        post('/api/arena/action', {'id': pb, 'type': 'ready'})

        start = time.time()
        saw_preparing = False
        saw_countdown = False
        questions = {}
        answered_rounds = set()
        final = None
        while time.time() - start < 150:
            sa = get_state(pa)
            get_state(pb)  # keep player B alive
            phase = sa['phase']
            if phase == 'preparing':
                saw_preparing = True
            if phase == 'countdown':
                saw_countdown = True
            if phase in ('question', 'reveal') and sa.get('question'):
                questions[sa['round']] = sa['question']['q']
                if phase == 'question' and sa['round'] not in answered_rounds:
                    answered_rounds.add(sa['round'])
                    post('/api/arena/action',
                         {'id': pa, 'type': 'answer', 'choice': 0})
                    post('/api/arena/action',
                         {'id': pb, 'type': 'answer', 'choice': 0})
            if phase == 'finished':
                final = sa
                break
            time.sleep(0.32)

        assert saw_countdown, 'never saw countdown'
        assert final is not None, 'match did not finish'
        assert len(questions) == 10, len(questions)
        assert len(set(questions.values())) == 10, 'duplicate question in one match'
        ai_used = [q for q in questions.values() if q not in curated_q]
        print('phases: preparing=%s countdown=%s rounds=%d bank=%d ai_used=%d' % (
            saw_preparing, saw_countdown, len(questions),
            final.get('bankSize', 0), len(ai_used)))
        print('ranks:', [(r['name'], r['score'], r['matchWins'])
                         for r in final['ranking']])
        assert ai_used, 'no AI-generated question was used in the match'
        assert final.get('bankSize', 0) > 30, final.get('bankSize')

        generated = get_json('/assets/data/arena-generated.json')
        print('served generated bank:', len(generated['questions']), 'items')
        assert len(generated['questions']) >= 10
        assert all(x.get('s') in (1, 4) and len(x.get('o') or []) == 4
                   and 0 <= x.get('a', -1) <= 3
                   for x in generated['questions'])
        print('ARENA HTTP SMOKE OK')
    finally:
        for pid in (pa, pb):
            try:
                post('/api/arena/action', {'id': pid, 'type': 'leave'})
            except Exception:
                pass


if __name__ == '__main__':
    main()
