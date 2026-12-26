import json
from pathlib import Path


def request(name, method, path, expected, body=None, auth=False, tests=None, prerequest=None):
    headers = []
    if body is not None:
        headers.append({"key": "Content-Type", "value": "application/json"})
    if auth:
        headers.append({"key": "Authorization", "value": "Bearer {{access_token}}"})
    assertions = [f"pm.test('HTTP {expected}', () => pm.response.to.have.status({expected}));"]
    if expected != 204:
        assertions.append("pm.test('Content-Type is JSON', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('application/json'));")
    assertions.extend(tests or [])
    item = {
        "name": name,
        "event": [
            {"listen": "test", "script": {"type": "text/javascript", "exec": assertions}},
        ],
        "request": {
            "method": method,
            "header": headers,
            "url": {"raw": "{{baseUrl}}" + path, "host": ["{{baseUrl}}"], "path": path.strip("/").split("/")},
        },
    }
    if body is not None:
        item["request"]["body"] = {"mode": "raw", "raw": json.dumps(body, ensure_ascii=False)}
    if prerequest:
        item["event"].insert(0, {"listen": "prerequest", "script": {"type": "text/javascript", "exec": prerequest}})
    return item


items = [
    request("Wrong method", "GET", "/api/auth/login", 405),
    request("Required password missing", "POST", "/api/auth/register", 422, {"username":"tester"}),
    request("Empty refresh", "POST", "/api/auth/refresh", 422, {}),
    request("Health — 200", "GET", "/api/health", 200, tests=["pm.test('Health payload', () => pm.expect(pm.response.json().status).to.eql('ok'));"]),
    request("Register — 201", "POST", "/api/auth/register", 201, {"username": "{{username}}", "password": "{{password}}"}, tests=["const body=pm.response.json(); pm.collectionVariables.set('user_id', body.id); pm.test('User schema', () => { pm.expect(body.username).to.eql(pm.collectionVariables.get('username')); pm.expect(body).to.not.have.property('password_hash'); });"]),
    request("Register duplicate — 409", "POST", "/api/auth/register", 409, {"username": "{{username}}", "password": "{{password}}"}),
    request("Register short password — 422", "POST", "/api/auth/register", 422, {"username": "short_password", "password": "short"}),
    request("Register XSS username — 422", "POST", "/api/auth/register", 422, {"username": "<script>alert(1)</script>", "password": "{{password}}"}),
    request("Login — 200 and tokens", "POST", "/api/auth/login", 200, {"username": "{{username}}", "password": "{{password}}"}, tests=["const body=pm.response.json(); pm.collectionVariables.set('access_token',body.access_token); pm.collectionVariables.set('refresh_token',body.refresh_token); pm.test('Token schema',()=>{pm.expect(body.token_type).to.eql('bearer'); pm.expect(body.expires_in).to.be.above(0); pm.expect(body.access_token.split('.')).to.have.length(3);});"]),
    request("Login wrong password — 401", "POST", "/api/auth/login", 401, {"username": "{{username}}", "password": "wrong-password"}),
    request("Login SQL injection — 401", "POST", "/api/auth/login", 401, {"username": "' OR 1=1 --", "password": "anything"}),
    request("Me — 200", "GET", "/api/me", 200, auth=True, tests=["pm.test('Current user',()=>pm.expect(pm.response.json().id).to.eql(pm.collectionVariables.get('user_id')));"]),
    request("Me without token — 401", "GET", "/api/me", 401),
    request("Me with altered JWT — 401", "GET", "/api/me", 401, tests=["pm.test('Error detail',()=>pm.expect(pm.response.json()).to.have.property('detail'));"], prerequest=["const token=pm.collectionVariables.get('access_token'); pm.request.headers.upsert({key:'Authorization',value:'Bearer '+token.slice(0,-4)+'aaaa'});"]),
    request("Initial progress — 200", "GET", "/api/progress", 200, auth=True, tests=["const body=pm.response.json(); pm.collectionVariables.set('version',body.version); pm.test('Initial values',()=>{pm.expect(body.current_level).to.eql(1);pm.expect(body.score).to.eql(0);pm.expect(body.achievements).to.be.an('array');});"]),
    request("Own profile progress","GET","/api/progress/{{user_id}}",200,auth=True,tests=["pm.test('Progress types',()=>{const p=pm.response.json();for(const k of ['version','score','best_score','current_level'])pm.expect(p[k]).to.be.a('number');pm.expect(p.updated_at).to.be.a('string');pm.expect(p.achievements).to.be.an('array')})"]),
    request("Required version missing", "PUT", "/api/progress", 422, {"current_level":1,"score":0},auth=True),
    request("Level skip — 400", "PUT", "/api/progress", 400, {"current_level": 3, "score": 0, "achievements": [], "expected_version": 1}, auth=True),
    request("Negative score — 422", "PUT", "/api/progress", 422, {"current_level": 1, "score": -1, "achievements": [], "expected_version": 1}, auth=True),
    request("Wrong score type — 422", "PUT", "/api/progress", 422, {"current_level": 1, "score": "100", "achievements": [], "expected_version": 1}, auth=True),
    request("Score cheat — 400", "PUT", "/api/progress", 400, {"current_level": 1, "score": 999999, "achievements": [], "expected_version": 1}, auth=True),
    request("Valid progress save — 200", "PUT", "/api/progress", 200, {"current_level": 2, "score": 1250, "achievements": ["first_coin"], "expected_version": 1}, auth=True, tests=["const body=pm.response.json();pm.collectionVariables.set('version',body.version);pm.test('Saved and monotonic record',()=>{pm.expect(body.current_level).to.eql(2);pm.expect(body.best_score).to.eql(1250);pm.expect(body.version).to.eql(2);});"]),
    request("Two-tab stale version — 409", "PUT", "/api/progress", 409, {"current_level": 2, "score": 1300, "achievements": [], "expected_version": 1}, auth=True),
    request("Other user register — 201", "POST", "/api/auth/register", 201, {"username": "other_{{username}}", "password": "{{password}}"}, tests=["pm.collectionVariables.set('other_user_id',pm.response.json().id);"]),
    request("IDOR other progress — 403", "GET", "/api/progress/{{other_user_id}}", 403, auth=True),
    request("Missing user progress — 404", "GET", "/api/progress/99999999", 404, auth=True),
    request("Leaderboard — 200 ordered", "GET", "/api/leaderboard", 200, tests=["const body=pm.response.json();pm.test('Array and entry schema',()=>{pm.expect(body).to.be.an('array');pm.expect(body[0]).to.have.all.keys('rank','username','best_score','current_level','achievements_count');});pm.test('Descending scores',()=>{for(let i=1;i<body.length;i++)pm.expect(body[i-1].best_score).to.be.at.least(body[i].best_score);});"]),
    request("Refresh rotation — 200", "POST", "/api/auth/refresh", 200, {"refresh_token": "{{refresh_token}}"}, tests=["const old=pm.collectionVariables.get('refresh_token');const body=pm.response.json();pm.collectionVariables.set('old_refresh_token',old);pm.collectionVariables.set('access_token',body.access_token);pm.collectionVariables.set('refresh_token',body.refresh_token);pm.test('Refresh token rotated',()=>pm.expect(body.refresh_token).to.not.eql(old));"]),
    request("Old refresh token — 401", "POST", "/api/auth/refresh", 401, {"refresh_token": "{{old_refresh_token}}"}),
    request("Login after rotation test — 200", "POST", "/api/auth/login", 200, {"username": "{{username}}", "password": "{{password}}"}, tests=["const body=pm.response.json();pm.collectionVariables.set('access_token',body.access_token);pm.collectionVariables.set('refresh_token',body.refresh_token);"]),
    request("Logout — 200", "POST", "/api/auth/logout", 200, {"refresh_token": "{{refresh_token}}"}),
    request("Refresh after logout — 401", "POST", "/api/auth/refresh", 401, {"refresh_token": "{{refresh_token}}"}),
    request("Access after logout — 401", "GET", "/api/me", 401, auth=True),
    request("Login for deletion — 200", "POST", "/api/auth/login", 200, {"username": "{{username}}", "password": "{{password}}"}, tests=["const body=pm.response.json();pm.collectionVariables.set('access_token',body.access_token);pm.collectionVariables.set('refresh_token',body.refresh_token);"]),
    request("Delete account — 204", "DELETE", "/api/me", 204, auth=True),
    request("OpenAPI — required routes", "GET", "/openapi.json", 200, tests=["const paths=pm.response.json().paths;pm.test('Required routes documented',()=>['/api/auth/register','/api/auth/login','/api/auth/refresh','/api/auth/logout','/api/me','/api/progress','/api/leaderboard'].forEach(path=>pm.expect(paths).to.have.property(path)));"]),
]

collection = {
    "info": {"_postman_id": "35c7c750-b06c-4ef9-abd2-35e80787c71d", "name": "Остров сокровищ — REST API", "description": "Позитивные, негативные и security-сценарии с assertions.", "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},
    "event": [{"listen": "prerequest", "script": {"type": "text/javascript", "exec": ["if(!pm.collectionVariables.get('username')){pm.collectionVariables.set('username','pm'+Date.now());}"]}}],
    "item": items,
    "variable": [
        {"key": "baseUrl", "value": "http://127.0.0.1:8000"},
        {"key": "username", "value": ""},
        {"key": "password", "value": "postman-password-123"},
        {"key": "access_token", "value": ""},
        {"key": "refresh_token", "value": ""},
    ],
}
Path("postman").mkdir(exist_ok=True)
Path("postman/treasure-island.postman_collection.json").write_text(json.dumps(collection, ensure_ascii=False, indent=2), encoding="utf-8")
print(f"Generated {len(items)} requests")
