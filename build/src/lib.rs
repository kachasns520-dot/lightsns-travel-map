wit_bindgen::generate!({ path: "wit", world: "runtime" });

use serde_json::{json, Value};
use std::collections::HashMap;

const MODULE_ID: &str = "lightsns-pc-page-travel-map";

struct Module;

fn host_call(operation: &str, input: &Value) -> Result<Value, String> {
    let raw = lightsns::module::host::call(operation, &input.to_string())?;
    let envelope: Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    if envelope["ok"].as_bool() == Some(true) {
        Ok(envelope.get("data").cloned().unwrap_or(Value::Null))
    } else {
        Err(format!(
            "{}: {}",
            envelope["code"].as_str().unwrap_or("INTERNAL"),
            envelope["message"].as_str().unwrap_or("")
        ))
    }
}

impl exports::lightsns::module::guest::Guest for Module {
    fn handle(event: String, input: String) -> Result<String, String> {
        let input: Value = serde_json::from_str(&input).map_err(|e| e.to_string())?;
        dispatch(&event, &input).map(|output| output.to_string())
    }
}

fn as_u64(v: &Value) -> u64 {
    v.as_u64()
        .or_else(|| v.as_i64().map(|n| n.max(0) as u64))
        .or_else(|| v.as_f64().map(|n| n.max(0.0) as u64))
        .or_else(|| v.as_str().and_then(|s| s.trim().parse::<u64>().ok()))
        .unwrap_or(0)
}

fn as_f64(v: &Value) -> f64 {
    v.as_f64()
        .or_else(|| v.as_str().and_then(|s| s.trim().parse::<f64>().ok()))
        .unwrap_or(0.0)
}

fn as_str_of(v: &Value) -> String {
    match v {
        Value::String(s) => s.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

fn pstr(input: &Value, key: &str) -> String {
    input
        .get("params")
        .and_then(|p| p.get(key))
        .map(as_str_of)
        .unwrap_or_default()
}

fn pu64(input: &Value, key: &str) -> u64 {
    input
        .get("params")
        .and_then(|p| p.get(key))
        .map(|v| as_u64(v))
        .unwrap_or(0)
}

fn pf64(input: &Value, key: &str) -> f64 {
    input
        .get("params")
        .and_then(|p| p.get(key))
        .map(|v| as_f64(v))
        .unwrap_or(0.0)
}

fn table_prefix() -> Result<String, String> {
    host_call("db.prefix", &json!({}))?
        .as_str()
        .map(|s| s.to_string())
        .ok_or_else(|| "无法读取数据表前缀".to_string())
}

fn exec(sql: &str, params: Value) -> Result<Value, String> {
    host_call("db.execute", &json!({ "sql": sql, "params": params }))
}

fn query(sql: &str, params: Value) -> Result<Value, String> {
    host_call("db.query", &json!({ "sql": sql, "params": params }))
}

fn now_unix() -> u64 {
    host_call("site.info", &json!({}))
        .ok()
        .and_then(|v| v.get("now_unix").and_then(Value::as_u64))
        .unwrap_or(0)
}

fn url_encode(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

fn geocode(q: &str) -> Result<Value, String> {
    let q = q.trim();
    if q.is_empty() {
        return Ok(json!({ "results": [] }));
    }
    let url = format!(
        "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=6&accept-language=zh-CN&q={}",
        url_encode(q)
    );
    let resp = host_call(
        "http.safe_fetch",
        &json!({
            "url": url,
            "headers": {
                "User-Agent": "LightSNS-TravelMap/1.0",
                "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.5"
            },
            "timeout_ms": 8000
        }),
    )?;
    let body = as_str_of(&resp["body"]);
    let arr: Value = serde_json::from_str(&body).unwrap_or(json!([]));
    let mut results = Vec::new();
    for item in arr.as_array().cloned().unwrap_or_default() {
        let lat = as_f64(&item["lat"]);
        let lng = as_f64(&item["lon"]);
        let display = as_str_of(&item["display_name"]);
        let mut name = as_str_of(&item["name"]);
        if name.is_empty() {
            name = display.split(',').next().unwrap_or("").trim().to_string();
        }
        let addr = item.get("address");
        let country = addr.and_then(|a| a.get("country")).map(as_str_of).unwrap_or_default();
        let country_code = addr
            .and_then(|a| a.get("country_code"))
            .map(as_str_of)
            .unwrap_or_default()
            .to_uppercase();
        results.push(json!({
            "name": name,
            "display_name": display,
            "lat": lat,
            "lng": lng,
            "country": country,
            "country_code": country_code
        }));
    }
    Ok(json!({ "results": results }))
}

fn reverse_geocode(lat: f64, lng: f64) -> Result<Value, String> {
    if !(lat >= -90.0 && lat <= 90.0) || !(lng >= -180.0 && lng <= 180.0) {
        return Err("位置坐标不正确".to_string());
    }
    let url = format!(
        "https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=14&accept-language=zh-CN&lat={:.6}&lon={:.6}",
        lat, lng
    );
    let resp = host_call(
        "http.safe_fetch",
        &json!({
            "url": url,
            "headers": {
                "User-Agent": "LightSNS-TravelMap/1.0",
                "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.5"
            },
            "timeout_ms": 8000
        }),
    )?;
    let body = as_str_of(&resp["body"]);
    let v: Value = serde_json::from_str(&body).unwrap_or(json!({}));
    let display = as_str_of(&v["display_name"]);
    let mut name = as_str_of(&v["name"]);
    if name.is_empty() {
        name = display.split(',').next().unwrap_or("").trim().to_string();
    }
    Ok(json!({
        "name": name,
        "display_name": display,
        "country": as_str_of(&v["address"]["country"]),
        "country_code": as_str_of(&v["address"]["country_code"]).to_uppercase()
    }))
}

const SHA256_K: [u32; 64] = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

fn sha256_hex(data: &[u8]) -> String {
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
        0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ];
    let mut msg = data.to_vec();
    let bit_len = (data.len() as u64).wrapping_mul(8);
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_be_bytes());
    for chunk in msg.chunks(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([chunk[i * 4], chunk[i * 4 + 1], chunk[i * 4 + 2], chunk[i * 4 + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let (mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh) =
            (h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7]);
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let t1 = hh.wrapping_add(s1).wrapping_add(ch).wrapping_add(SHA256_K[i]).wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);
            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }
        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }
    let mut out = String::new();
    for v in h.iter() {
        out.push_str(&format!("{:08x}", v));
    }
    out
}

fn password_hash(uid: u64, password: &str) -> String {
    let pepper = host_call("site.secret.derive", &json!({ "purpose": MODULE_ID }))
        .ok()
        .and_then(|v| v.get("secret_hex").and_then(Value::as_str).map(|s| s.to_string()))
        .unwrap_or_default();
    sha256_hex(format!("{}:{}:{}", pepper, uid, password).as_bytes())
}

fn user_password_hash(uid: u64) -> Result<String, String> {
    let p = table_prefix()?;
    let rows = query(
        &format!("SELECT password_hash FROM {}travel_setting WHERE user_id = ? LIMIT 1", p),
        json!([uid]),
    )?;
    Ok(rows
        .as_array()
        .and_then(|a| a.first())
        .map(|r| as_str_of(&r["password_hash"]))
        .unwrap_or_default())
}

fn token_valid(uid: u64, token: &str) -> Result<bool, String> {
    if token.is_empty() {
        return Ok(false);
    }
    let p = table_prefix()?;
    let now = now_unix();
    let rows = query(
        &format!(
            "SELECT token FROM {}travel_unlock WHERE token = ? AND user_id = ? AND expires_at > ? LIMIT 1",
            p
        ),
        json!([token, uid, now]),
    )?;
    Ok(rows.as_array().map(|a| !a.is_empty()).unwrap_or(false))
}

fn map_locked(uid: u64, caller: u64, token: &str) -> Result<bool, String> {
    if caller == uid {
        return Ok(false);
    }
    let hash = user_password_hash(uid)?;
    if hash.is_empty() {
        return Ok(false);
    }
    Ok(!token_valid(uid, token)?)
}

fn load_groups(uid: u64) -> Result<Value, String> {
    let p = table_prefix()?;
    let rows = query(
        &format!("SELECT id, name FROM {}travel_group WHERE user_id = ? ORDER BY sort_order, id", p),
        json!([uid]),
    )?;
    let mut groups = Vec::new();
    for g in rows.as_array().cloned().unwrap_or_default() {
        groups.push(json!({
            "id": as_u64(&g["id"]),
            "name": as_str_of(&g["name"]),
        }));
    }
    Ok(Value::Array(groups))
}

fn valid_date(s: &str) -> bool {
    if s.is_empty() {
        return true;
    }
    let b = s.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return false;
    }
    b.iter()
        .enumerate()
        .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
}

fn table_exists(table: &str) -> Result<bool, String> {
    let rows = query(
        "SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1",
        json!([table]),
    )?;
    Ok(rows.as_array().map(|a| !a.is_empty()).unwrap_or(false))
}

fn column_exists(table: &str, col: &str) -> Result<bool, String> {
    let rows = query(
        "SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1",
        json!([table, col]),
    )?;
    Ok(rows.as_array().map(|a| !a.is_empty()).unwrap_or(false))
}

fn ensure_schema() -> Result<(), String> {
    let p = table_prefix()?;
    let trip_table = format!("{}travel_trip", p);
    if table_exists(&trip_table)? && !column_exists(&trip_table, "user_id")? {
        exec(&format!("DROP TABLE IF EXISTS {}travel_photo", p), json!([]))?;
        exec(&format!("DROP TABLE IF EXISTS {}travel_spot", p), json!([]))?;
        exec(&format!("DROP TABLE IF EXISTS {}travel_trip", p), json!([]))?;
    }
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_trip (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                title VARCHAR(200) NOT NULL,
                summary TEXT NULL,
                start_date VARCHAR(10) NULL,
                end_date VARCHAR(10) NULL,
                created_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (id),
                KEY idx_user (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_spot (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                trip_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                name VARCHAR(200) NOT NULL,
                lat DOUBLE NOT NULL DEFAULT 0,
                lng DOUBLE NOT NULL DEFAULT 0,
                visited_on VARCHAR(10) NULL,
                mode VARCHAR(30) NOT NULL DEFAULT 'cycling',
                note TEXT NULL,
                sort_order INT NOT NULL DEFAULT 0,
                created_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (id),
                KEY idx_trip (trip_id),
                KEY idx_user (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_photo (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                trip_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                spot_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                upload_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                url VARCHAR(500) NOT NULL DEFAULT '',
                thumb_url VARCHAR(500) NOT NULL DEFAULT '',
                caption VARCHAR(300) NOT NULL DEFAULT '',
                sort_order INT NOT NULL DEFAULT 0,
                created_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (id),
                KEY idx_spot (spot_id),
                KEY idx_trip (trip_id),
                KEY idx_user (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_comment (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                trip_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                spot_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                body VARCHAR(1000) NOT NULL DEFAULT '',
                created_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (id),
                KEY idx_spot (spot_id),
                KEY idx_trip (trip_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    let trip_table = format!("{}travel_trip", p);
    if table_exists(&trip_table)? && !column_exists(&trip_table, "group_id")? {
        exec(
            &format!(
                "ALTER TABLE {} ADD COLUMN group_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER user_id",
                trip_table
            ),
            json!([]),
        )?;
    }
    if table_exists(&trip_table)? && !column_exists(&trip_table, "share_post_id")? {
        exec(
            &format!(
                "ALTER TABLE {} ADD COLUMN share_post_id BIGINT UNSIGNED NOT NULL DEFAULT 0 AFTER group_id",
                trip_table
            ),
            json!([]),
        )?;
    }
    let spot_table = format!("{}travel_spot", p);
    if table_exists(&spot_table)? && !column_exists(&spot_table, "country")? {
        exec(
            &format!(
                "ALTER TABLE {} ADD COLUMN country VARCHAR(80) NOT NULL DEFAULT '' AFTER mode",
                spot_table
            ),
            json!([]),
        )?;
    }
    if table_exists(&spot_table)? && !column_exists(&spot_table, "country_code")? {
        exec(
            &format!(
                "ALTER TABLE {} ADD COLUMN country_code VARCHAR(8) NOT NULL DEFAULT '' AFTER country",
                spot_table
            ),
            json!([]),
        )?;
    }
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_group (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                name VARCHAR(100) NOT NULL DEFAULT '',
                sort_order INT NOT NULL DEFAULT 0,
                created_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (id),
                KEY idx_user (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_link (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                trip_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                spot_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                kind VARCHAR(20) NOT NULL DEFAULT 'link',
                title VARCHAR(200) NOT NULL DEFAULT '',
                url VARCHAR(500) NOT NULL DEFAULT '',
                created_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (id),
                KEY idx_spot (spot_id),
                KEY idx_user (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_setting (
                user_id BIGINT UNSIGNED NOT NULL,
                password_hash VARCHAR(128) NOT NULL DEFAULT '',
                updated_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_unlock (
                token VARCHAR(64) NOT NULL,
                user_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                expires_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (token),
                KEY idx_user (user_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    exec(
        &format!(
            "CREATE TABLE IF NOT EXISTS {}travel_report (
                id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
                comment_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                spot_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                reporter_id BIGINT UNSIGNED NOT NULL DEFAULT 0,
                created_at BIGINT UNSIGNED NOT NULL DEFAULT 0,
                PRIMARY KEY (id),
                UNIQUE KEY uniq_comment_reporter (comment_id, reporter_id),
                KEY idx_comment (comment_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci",
            p
        ),
        json!([]),
    )?;
    Ok(())
}

fn bind_photo(photo_table: &str, row_id: u64, upload_id: u64) -> Result<(), String> {
    host_call(
        "upload.bind",
        &json!({
            "upload_id": upload_id,
            "biz": "module",
            "target_id": row_id,
            "detail": {
                "module": MODULE_ID,
                "name": "旅行地图照片",
                "table": photo_table,
                "key": "id",
                "column": "url"
            }
        }),
    )?;
    Ok(())
}

fn rebind_uploads() -> Result<(), String> {
    let p = table_prefix()?;
    let photo_table = format!("{}travel_photo", p);
    let rows = query(
        &format!("SELECT id, upload_id FROM {}travel_photo WHERE upload_id > 0", p),
        json!([]),
    )?;
    for row in rows.as_array().cloned().unwrap_or_default() {
        let row_id = as_u64(&row["id"]);
        let upload_id = as_u64(&row["upload_id"]);
        if row_id == 0 || upload_id == 0 {
            continue;
        }
        if let Err(err) = bind_photo(&photo_table, row_id, upload_id) {
            if !err.contains("NOT_FOUND") {
                return Err(err);
            }
        }
    }
    Ok(())
}

fn user_brief(uid: u64) -> Value {
    if uid == 0 {
        return Value::Null;
    }
    let users = host_call("user.list", &json!({ "user_ids": [uid] })).unwrap_or(json!([]));
    if let Some(first) = users.as_array().and_then(|a| a.first()) {
        return json!({
            "user_id": uid,
            "nickname": as_str_of(&first["nickname"]),
            "avatar_url": as_str_of(&first["avatar_url"]),
            "profile_path": as_str_of(&first["profile_path"]),
            "description": as_str_of(&first["description"]),
        });
    }
    json!({ "user_id": uid, "nickname": format!("用户 {}", uid), "avatar_url": "", "profile_path": "", "description": "" })
}

fn is_comment_moderator(uid: u64) -> bool {
    if uid == 0 {
        return false;
    }
    host_call(
        "auth.check",
        &json!({ "user_id": uid, "permission": "comment.delete" }),
    )
    .ok()
    .and_then(|v| v.get("allowed").and_then(Value::as_bool))
    .unwrap_or(false)
}

fn audit_user_text(uid: u64, text: &str) -> Result<String, String> {
    match host_call("audit.text", &json!({ "text": text, "user_id": uid })) {
        Ok(res) => {
            if res.get("allowed").and_then(Value::as_bool) == Some(false) {
                let msg = as_str_of(&res["message"]);
                if msg.is_empty() {
                    Err("内容不符合站点规则".to_string())
                } else {
                    Err(msg)
                }
            } else {
                let stored = as_str_of(&res["text"]);
                if stored.is_empty() {
                    Ok(text.to_string())
                } else {
                    Ok(stored)
                }
            }
        }
        Err(_) => Err("评论审核服务暂时不可用，请稍后再试".to_string()),
    }
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn push_activity(uid: u64, activity_type: &str, text: String, link: String) {
    if uid == 0 {
        return;
    }
    let has_pw = user_password_hash(uid)
        .map(|h| !h.is_empty())
        .unwrap_or(true);
    if has_pw {
        return;
    }
    let _ = host_call(
        "activity.add",
        &json!({
            "user_id": uid,
            "activity_type": activity_type,
            "payload": { "text": text, "link": link }
        }),
    );
}

fn notify_spot_comment(spot_id: u64, spot_name: &str, owner: u64, commenter: u64, body: &str) {
    if owner == 0 || owner == commenter {
        return;
    }
    let u = user_brief(commenter);
    let nick = as_str_of(&u["nickname"]);
    let who = if nick.is_empty() { "有人".to_string() } else { nick };
    let name = if spot_name.is_empty() { "点位".to_string() } else { spot_name.to_string() };
    let preview: String = body.chars().take(80).collect();
    let _ = host_call(
        "notice.send",
        &json!({
            "user_id": owner,
            "notice_type": "travel_map_comment",
            "content": format!("{} 评论了你的点位「{}」：{}", who, name, preview),
            "from_id": commenter,
            "target_id": spot_id,
            "target_type": "travel_map_spot",
            "target_info": format!("点位「{}」", name),
            "landing_path": format!("/travel/spot/{}", spot_id)
        }),
    );
}

fn load_trips_for_user(uid: u64) -> Result<Value, String> {
    let p = table_prefix()?;
    let trips_raw = query(
        &format!(
            "SELECT id, title, COALESCE(summary,'') AS summary, COALESCE(start_date,'') AS start_date, COALESCE(end_date,'') AS end_date, group_id, share_post_id, updated_at FROM {}travel_trip WHERE user_id = ? ORDER BY COALESCE(start_date,'') DESC, id DESC",
            p
        ),
        json!([uid]),
    )?;
    let spots_raw = query(
        &format!(
            "SELECT id, trip_id, name, lat, lng, COALESCE(visited_on,'') AS visited_on, mode, COALESCE(note,'') AS note, COALESCE(country,'') AS country, COALESCE(country_code,'') AS country_code, sort_order FROM {}travel_spot WHERE user_id = ? ORDER BY trip_id, sort_order, id",
            p
        ),
        json!([uid]),
    )?;
    let photos_raw = query(
        &format!(
            "SELECT id, trip_id, spot_id, url, COALESCE(thumb_url,'') AS thumb_url, COALESCE(caption,'') AS caption FROM {}travel_photo WHERE user_id = ? ORDER BY spot_id, id",
            p
        ),
        json!([uid]),
    )?;

    let comments_raw = query(
        &format!(
            "SELECT c.id, c.spot_id, c.user_id, c.body, c.created_at FROM {}travel_comment c JOIN {}travel_spot s ON s.id = c.spot_id WHERE s.user_id = ? ORDER BY c.id ASC",
            p, p
        ),
        json!([uid]),
    )?;
    let mut comment_user_ids: Vec<u64> = Vec::new();
    for c in comments_raw.as_array().cloned().unwrap_or_default() {
        let cid = as_u64(&c["user_id"]);
        if cid > 0 && !comment_user_ids.contains(&cid) {
            comment_user_ids.push(cid);
        }
    }
    let comment_users_raw = if comment_user_ids.is_empty() {
        json!([])
    } else {
        host_call("user.list", &json!({ "user_ids": comment_user_ids })).unwrap_or(json!([]))
    };
    let mut comment_users: HashMap<u64, Value> = HashMap::new();
    for u in comment_users_raw.as_array().cloned().unwrap_or_default() {
        comment_users.insert(as_u64(&u["user_id"]), u);
    }
    let mut comments_by_spot: HashMap<u64, Vec<Value>> = HashMap::new();
    for c in comments_raw.as_array().cloned().unwrap_or_default() {
        let sid = as_u64(&c["spot_id"]);
        let cid = as_u64(&c["user_id"]);
        let u = comment_users.get(&cid);
        comments_by_spot.entry(sid).or_default().push(json!({
            "id": as_u64(&c["id"]),
            "user_id": cid,
            "nickname": u.map(|x| as_str_of(&x["nickname"])).unwrap_or_default(),
            "avatar_url": u.map(|x| as_str_of(&x["avatar_url"])).unwrap_or_default(),
            "profile_path": u.map(|x| as_str_of(&x["profile_path"])).unwrap_or_default(),
            "body": as_str_of(&c["body"]),
            "created_at": as_u64(&c["created_at"]),
        }));
    }

    let links_raw = query(
        &format!("SELECT id, spot_id, kind, title, url FROM {}travel_link WHERE user_id = ? ORDER BY id ASC", p),
        json!([uid]),
    )?;
    let mut links_by_spot: HashMap<u64, Vec<Value>> = HashMap::new();
    for l in links_raw.as_array().cloned().unwrap_or_default() {
        links_by_spot.entry(as_u64(&l["spot_id"])).or_default().push(json!({
            "id": as_u64(&l["id"]),
            "kind": as_str_of(&l["kind"]),
            "title": as_str_of(&l["title"]),
            "url": as_str_of(&l["url"]),
        }));
    }

    let mut photos_by_spot: HashMap<u64, Vec<Value>> = HashMap::new();
    for ph in photos_raw.as_array().cloned().unwrap_or_default() {
        let sid = as_u64(&ph["spot_id"]);
        photos_by_spot.entry(sid).or_default().push(json!({
            "id": as_u64(&ph["id"]),
            "url": as_str_of(&ph["url"]),
            "thumb_url": as_str_of(&ph["thumb_url"]),
            "caption": as_str_of(&ph["caption"]),
        }));
    }

    let mut spots_by_trip: HashMap<u64, Vec<Value>> = HashMap::new();
    for sp in spots_raw.as_array().cloned().unwrap_or_default() {
        let tid = as_u64(&sp["trip_id"]);
        let sid = as_u64(&sp["id"]);
        let photos = photos_by_spot.remove(&sid).unwrap_or_default();
        let comments = comments_by_spot.remove(&sid).unwrap_or_default();
        let links = links_by_spot.remove(&sid).unwrap_or_default();
        spots_by_trip.entry(tid).or_default().push(json!({
            "id": sid,
            "name": as_str_of(&sp["name"]),
            "lat": as_f64(&sp["lat"]),
            "lng": as_f64(&sp["lng"]),
            "visited_on": as_str_of(&sp["visited_on"]),
            "mode": as_str_of(&sp["mode"]),
            "note": as_str_of(&sp["note"]),
            "country": as_str_of(&sp["country"]),
            "country_code": as_str_of(&sp["country_code"]),
            "sort_order": as_u64(&sp["sort_order"]) as i64,
            "photos": photos,
            "comments": comments,
            "links": links,
        }));
    }

    let mut trips: Vec<Value> = Vec::new();
    for t in trips_raw.as_array().cloned().unwrap_or_default() {
        let tid = as_u64(&t["id"]);
        let spots = spots_by_trip.remove(&tid).unwrap_or_default();
        trips.push(json!({
            "id": tid,
            "title": as_str_of(&t["title"]),
            "summary": as_str_of(&t["summary"]),
            "start_date": as_str_of(&t["start_date"]),
            "end_date": as_str_of(&t["end_date"]),
            "group_id": as_u64(&t["group_id"]),
            "share_post_id": as_u64(&t["share_post_id"]),
            "spots": spots,
        }));
    }
    Ok(Value::Array(trips))
}

fn trip_owner(trip_id: u64) -> Result<u64, String> {
    let p = table_prefix()?;
    let rows = query(
        &format!("SELECT user_id FROM {}travel_trip WHERE id = ? LIMIT 1", p),
        json!([trip_id]),
    )?;
    let owner = rows
        .as_array()
        .and_then(|a| a.first())
        .map(|r| as_u64(&r["user_id"]))
        .unwrap_or(0);
    if owner == 0 {
        return Err("行程不存在".to_string());
    }
    Ok(owner)
}

fn spot_owner(spot_id: u64) -> Result<u64, String> {
    let p = table_prefix()?;
    let rows = query(
        &format!("SELECT user_id FROM {}travel_spot WHERE id = ? LIMIT 1", p),
        json!([spot_id]),
    )?;
    let owner = rows
        .as_array()
        .and_then(|a| a.first())
        .map(|r| as_u64(&r["user_id"]))
        .unwrap_or(0);
    if owner == 0 {
        return Err("点位不存在".to_string());
    }
    Ok(owner)
}

fn delete_photo_row(p: &str, photo_id: u64) -> Result<(), String> {
    let rows = query(
        &format!("SELECT upload_id FROM {}travel_photo WHERE id = ? LIMIT 1", p),
        json!([photo_id]),
    )?;
    if let Some(row) = rows.as_array().and_then(|a| a.first()) {
        let upload_id = as_u64(&row["upload_id"]);
        if upload_id > 0 {
            let detail = json!({
                "module": MODULE_ID,
                "name": "旅行地图照片",
                "table": format!("{}travel_photo", p),
                "key": "id",
                "column": "url"
            });
            if let Err(err) = host_call(
                "upload.unbind",
                &json!({
                    "biz": "module",
                    "target_id": photo_id,
                    "detail": detail
                }),
            ) {
                if !err.contains("NOT_FOUND") {
                    return Err(err);
                }
            }
        }
    }
    exec(&format!("DELETE FROM {}travel_photo WHERE id = ?", p), json!([photo_id]))?;
    Ok(())
}

fn dispatch(event: &str, input: &Value) -> Result<Value, String> {
    let caller = as_u64(input.get("user_id").unwrap_or(&json!(0)));
    match event {
        "install" | "update" => {
            ensure_schema()?;
            rebind_uploads()?;
            Ok(Value::Null)
        }
        "enable" | "disable" => Ok(Value::Null),
        "uninstall" => Ok(Value::Null),

        "bootstrap" => {
            let me = if caller > 0 { user_brief(caller) } else { Value::Null };
            let site_name = host_call("site.info", &json!({}))
                .ok()
                .and_then(|v| v.get("name").and_then(Value::as_str).map(|s| s.to_string()))
                .unwrap_or_else(|| "LightSNS".to_string());
            Ok(json!({
                "is_login": caller > 0,
                "user_id": caller,
                "user": me,
                "site_name": site_name,
                "can_moderate_comments": is_comment_moderator(caller)
            }))
        }

        "directory" => {
            let p = table_prefix()?;
            let trip_rows = query(
                &format!(
                    "SELECT user_id, COUNT(*) AS trips FROM {}travel_trip GROUP BY user_id ORDER BY MAX(updated_at) DESC, MAX(id) DESC LIMIT 60",
                    p
                ),
                json!([]),
            )?;
            let spot_rows = query(
                &format!("SELECT user_id, COUNT(*) AS spots FROM {}travel_spot GROUP BY user_id", p),
                json!([]),
            )?;
            let mut spot_counts: HashMap<u64, u64> = HashMap::new();
            for r in spot_rows.as_array().cloned().unwrap_or_default() {
                spot_counts.insert(as_u64(&r["user_id"]), as_u64(&r["spots"]));
            }
            let mut ids: Vec<u64> = Vec::new();
            let mut trip_counts: HashMap<u64, u64> = HashMap::new();
            for r in trip_rows.as_array().cloned().unwrap_or_default() {
                let uid = as_u64(&r["user_id"]);
                if uid == 0 {
                    continue;
                }
                ids.push(uid);
                trip_counts.insert(uid, as_u64(&r["trips"]));
            }
            let users_raw = if ids.is_empty() {
                json!([])
            } else {
                host_call("user.list", &json!({ "user_ids": ids })).unwrap_or(json!([]))
            };
            let mut users = Vec::new();
            for u in users_raw.as_array().cloned().unwrap_or_default() {
                let uid = as_u64(&u["user_id"]);
                users.push(json!({
                    "user_id": uid,
                    "nickname": as_str_of(&u["nickname"]),
                    "avatar_url": as_str_of(&u["avatar_url"]),
                    "profile_path": as_str_of(&u["profile_path"]),
                    "trip_count": trip_counts.get(&uid).cloned().unwrap_or(0),
                    "spot_count": spot_counts.get(&uid).cloned().unwrap_or(0),
                }));
            }
            let feed_rows = query(
                &format!(
                    "SELECT t.id, t.user_id, t.updated_at FROM {}travel_trip t LEFT JOIN {}travel_setting s ON s.user_id = t.user_id WHERE s.user_id IS NULL ORDER BY t.updated_at DESC, t.id DESC LIMIT 12",
                    p, p
                ),
                json!([]),
            )
            .unwrap_or(json!([]));
            let mut loaded_trips: HashMap<u64, Vec<Value>> = HashMap::new();
            let mut feed: Vec<Value> = Vec::new();
            for fr in feed_rows.as_array().cloned().unwrap_or_default() {
                let uid = as_u64(&fr["user_id"]);
                let tid = as_u64(&fr["id"]);
                if uid == 0 {
                    continue;
                }
                if !loaded_trips.contains_key(&uid) {
                    let list = load_trips_for_user(uid)
                        .ok()
                        .and_then(|v| v.as_array().cloned())
                        .unwrap_or_default();
                    loaded_trips.insert(uid, list);
                }
                let trip = loaded_trips
                    .get(&uid)
                    .and_then(|list| list.iter().find(|t| as_u64(&t["id"]) == tid))
                    .cloned();
                let uinfo = users.iter().find(|u| as_u64(&u["user_id"]) == uid).cloned();
                if let (Some(mut t), Some(u)) = (trip, uinfo) {
                    if let Some(o) = t.as_object_mut() {
                        o.insert("updated_at".to_string(), json!(as_u64(&fr["updated_at"])));
                        o.insert("user".to_string(), u);
                    }
                    feed.push(t);
                }
            }
            Ok(json!({
                "users": users,
                "feed": feed,
                "is_login": caller > 0,
                "my_user_id": caller
            }))
        }

        "user_map" => {
            let mut uid = pu64(input, "uid");
            if uid == 0 {
                uid = caller;
            }
            if uid == 0 {
                return Err("请先登录".to_string());
            }
            let token = pstr(input, "pw");
            if map_locked(uid, caller, &token)? {
                return Ok(json!({
                    "locked": true,
                    "user": user_brief(uid),
                    "is_login": caller > 0,
                    "is_self": false
                }));
            }
            let trips = load_trips_for_user(uid)?;
            let groups = load_groups(uid)?;
            let user = user_brief(uid);
            Ok(json!({
                "user": user,
                "trips": trips,
                "groups": groups,
                "is_self": uid == caller,
                "is_login": caller > 0
            }))
        }

        "my_map" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let trips = load_trips_for_user(caller)?;
            let groups = load_groups(caller)?;
            Ok(json!({
                "user": user_brief(caller),
                "trips": trips,
                "groups": groups,
                "is_self": true,
                "is_login": true
            }))
        }

        "trip_detail" => {
            let id = pu64(input, "id");
            if id == 0 {
                return Err("缺少行程编号".to_string());
            }
            let owner = trip_owner(id)?;
            if map_locked(owner, caller, &pstr(input, "pw"))? {
                return Ok(json!({
                    "locked": true,
                    "user": user_brief(owner),
                    "is_login": caller > 0,
                    "is_self": false
                }));
            }
            let trips = load_trips_for_user(owner)?;
            let mut found = Value::Null;
            for t in trips.as_array().cloned().unwrap_or_default() {
                if as_u64(&t["id"]) == id {
                    found = t;
                    break;
                }
            }
            if found.is_null() {
                return Err("行程不存在".to_string());
            }
            let mut share_path = String::new();
            let share_id = as_u64(&found["share_post_id"]);
            if share_id > 0 {
                share_path = host_call(
                    "site.entity.path",
                    &json!({ "kind": "post", "id": share_id, "post_type": "article" }),
                )
                .ok()
                .and_then(|v| v.get("path").and_then(Value::as_str).map(|s| s.to_string()))
                .unwrap_or_default();
            }
            Ok(json!({
                "trip": found,
                "user": user_brief(owner),
                "is_self": owner == caller,
                "is_login": caller > 0,
                "share_post_path": share_path
            }))
        }

        "trip_save" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let group_id = pu64(input, "group_id");
            let title = pstr(input, "title").trim().to_string();
            if title.is_empty() {
                return Err("请填写行程标题".to_string());
            }
            if title.chars().count() > 80 {
                return Err("行程标题不能超过 80 个字".to_string());
            }
            let summary = pstr(input, "summary").trim().to_string();
            if summary.chars().count() > 2000 {
                return Err("行程简介不能超过 2000 个字".to_string());
            }
            let start_date = pstr(input, "start_date").trim().to_string();
            let end_date = pstr(input, "end_date").trim().to_string();
            if !valid_date(&start_date) || !valid_date(&end_date) {
                return Err("日期格式应为 YYYY-MM-DD".to_string());
            }
            if !start_date.is_empty() && !end_date.is_empty() && start_date > end_date {
                return Err("结束日期不能早于开始日期".to_string());
            }
            let p = table_prefix()?;
            let now = now_unix();
            if group_id > 0 {
                let grows = query(
                    &format!("SELECT user_id FROM {}travel_group WHERE id = ? LIMIT 1", p),
                    json!([group_id]),
                )?;
                let gowner = grows
                    .as_array()
                    .and_then(|a| a.first())
                    .map(|r| as_u64(&r["user_id"]))
                    .unwrap_or(0);
                if gowner != caller {
                    return Err("分组不存在".to_string());
                }
            }
            if id == 0 {
                let act_text = format!("在旅行地图发布了新行程「{}」", title);
                let r = exec(
                    &format!(
                        "INSERT INTO {}travel_trip (user_id, group_id, title, summary, start_date, end_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
                        p
                    ),
                    json!([caller, group_id, title, summary, start_date, end_date, now, now]),
                )?;
                let new_id = as_u64(&r["last_insert_id"]);
                push_activity(caller, "travelmap_trip_created", act_text, format!("/travel/trip/{}", new_id));
                return Ok(json!({ "id": new_id, "$msg": "行程已保存" }));
            }
            let owner = trip_owner(id)?;
            if owner != caller {
                return Err("只能修改自己的行程".to_string());
            }
            exec(
                &format!(
                    "UPDATE {}travel_trip SET group_id=?, title=?, summary=?, start_date=?, end_date=?, updated_at=? WHERE id=? AND user_id=?",
                    p
                ),
                json!([group_id, title, summary, start_date, end_date, now, id, caller]),
            )?;
            Ok(json!({ "id": id, "$msg": "行程已保存" }))
        }

        "trip_import" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let title_raw = pstr(input, "title").trim().to_string();
            let title: String = if title_raw.is_empty() { "导入的行程".to_string() } else { title_raw.chars().take(80).collect() };
            let summary: String = pstr(input, "summary").chars().take(2000).collect();
            let start_date = pstr(input, "start_date");
            let end_date = pstr(input, "end_date");
            let spots_json = pstr(input, "spots");
            let arr: Vec<Value> = serde_json::from_str(&spots_json)
                .map_err(|_| "导入数据格式不正确".to_string())?;
            if arr.is_empty() {
                return Err("没有可导入的点位".to_string());
            }
            if arr.len() > 200 {
                return Err("一次最多导入 200 个点位".to_string());
            }
            let p = table_prefix()?;
            let now = now_unix();
            let r = exec(
                &format!(
                    "INSERT INTO {}travel_trip (user_id, group_id, title, summary, start_date, end_date, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
                    p
                ),
                json!([caller, 0, title, summary, start_date, end_date, now, now]),
            )?;
            let trip_id = as_u64(&r["last_insert_id"]);
            let mut count: usize = 0;
            for (idx, item) in arr.iter().enumerate() {
                let name = as_str_of(&item["name"]).trim().chars().take(80).collect::<String>();
                let name = if name.is_empty() { format!("点位 {}", idx + 1) } else { name };
                let lat = as_f64(&item["lat"]);
                let lng = as_f64(&item["lng"]);
                if !(lat.is_finite() && lng.is_finite() && lat >= -90.0 && lat <= 90.0 && lng >= -180.0 && lng <= 180.0) {
                    continue;
                }
                let visited_on: String = as_str_of(&item["visited_on"]).chars().take(20).collect();
                let mode_raw = as_str_of(&item["mode"]);
                let mode: String = if mode_raw.is_empty() { "cycling".to_string() } else { mode_raw.chars().take(20).collect() };
                let note: String = as_str_of(&item["note"]).chars().take(2000).collect();
                let country: String = as_str_of(&item["country"]).chars().take(80).collect();
                let country_code: String = as_str_of(&item["country_code"]).chars().take(16).collect();
                exec(
                    &format!(
                        "INSERT INTO {}travel_spot (trip_id, user_id, name, lat, lng, visited_on, mode, note, country, country_code, sort_order, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        p
                    ),
                    json!([trip_id, caller, name, lat, lng, visited_on, mode, note, country, country_code, count as i64, now]),
                )?;
                count += 1;
            }
            if count == 0 {
                let _ = exec(&format!("DELETE FROM {}travel_trip WHERE id = ?", p), json!([trip_id]));
                return Err("没有有效坐标可导入".to_string());
            }
            push_activity(caller, "travelmap_trip_imported", format!("在旅行地图导入了新行程「{}」", title), format!("/travel/trip/{}", trip_id));
            Ok(json!({ "id": trip_id, "count": count, "$msg": "已导入行程" }))
        }

        "trip_delete" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let owner = trip_owner(id)?;
            if owner != caller {
                return Err("只能删除自己的行程".to_string());
            }
            let p = table_prefix()?;
            let photo_rows = query(
                &format!("SELECT id FROM {}travel_photo WHERE trip_id = ?", p),
                json!([id]),
            )?;
            for r in photo_rows.as_array().cloned().unwrap_or_default() {
                delete_photo_row(&p, as_u64(&r["id"]))?;
            }
            exec(&format!("DELETE FROM {}travel_spot WHERE trip_id = ?", p), json!([id]))?;
            exec(&format!("DELETE FROM {}travel_trip WHERE id = ?", p), json!([id]))?;
            Ok(json!({ "$msg": "行程已删除" }))
        }

        "share_post" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            if id == 0 {
                return Err("缺少行程编号".to_string());
            }
            let owner = trip_owner(id)?;
            if owner != caller {
                return Err("只能分享自己的行程".to_string());
            }
            let locked = !user_password_hash(caller)?.is_empty();
            let p = table_prefix()?;
            let rows = query(
                &format!("SELECT id, title, COALESCE(summary,'') AS summary, share_post_id FROM {}travel_trip WHERE id = ? AND user_id = ? LIMIT 1", p),
                json!([id, caller]),
            )?;
            let row = rows
                .as_array()
                .and_then(|a| a.first())
                .cloned()
                .ok_or_else(|| "行程不存在".to_string())?;
            let title = as_str_of(&row["title"]);
            let summary = as_str_of(&row["summary"]);
            let existing_id = as_u64(&row["share_post_id"]);
            let home = host_call("site.info", &json!({}))
                .ok()
                .and_then(|v| v.get("home_url").and_then(Value::as_str).map(|s| s.to_string()))
                .unwrap_or_default();
            let home = home.trim_end_matches('/').to_string();
            let cover_rows = query(
                &format!("SELECT url FROM {}travel_photo WHERE trip_id = ? AND url <> '' ORDER BY id LIMIT 1", p),
                json!([id]),
            )?;
            let mut cover = cover_rows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_str_of(&r["url"]))
                .unwrap_or_default();
            if !cover.is_empty() && !(cover.starts_with("http://") || cover.starts_with("https://")) {
                if cover.starts_with('/') {
                    cover = format!("{}{}", home, cover);
                } else {
                    cover = format!("{}/{}", home, cover);
                }
            }
            let spot_rows = query(
                &format!("SELECT COUNT(*) AS n FROM {}travel_spot WHERE trip_id = ?", p),
                json!([id]),
            )?;
            let spot_n = spot_rows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["n"]))
                .unwrap_or(0);
            let link = format!("{}/travel/trip/{}", home, id);
            let desc = if summary.is_empty() {
                format!("共 {} 个点位的旅行行程", spot_n)
            } else {
                summary.clone()
            };
            let mut html = format!("<p>{}</p>", escape_html(&desc));
            if locked {
                html.push_str("<p>该行程设有访问密码，查看地图时需输入密码。</p>");
            }
            html.push_str(&format!(
                "<p>共 {} 个点位 · <a href=\"{}\">在旅行地图查看完整行程 →</a></p>",
                spot_n,
                escape_html(&link)
            ));
            let excerpt: String = desc.chars().take(120).collect();
            let mut meta = json!({ "article_excerpt": excerpt });
            if !cover.is_empty() {
                meta["cover"] = json!(cover);
            }
            let mut post_id = existing_id;
            if post_id == 0 {
                let created = host_call(
                    "post.create",
                    &json!({
                        "author_id": caller,
                        "post_type": "article",
                        "title": title,
                        "content": html,
                        "meta": meta,
                        "request_id": format!("travelmap_trip_{}", id)
                    }),
                )?;
                post_id = as_u64(&created["post_id"]);
                if post_id == 0 {
                    return Err("分享到广场失败".to_string());
                }
                exec(
                    &format!("UPDATE {}travel_trip SET share_post_id = ? WHERE id = ? AND user_id = ?", p),
                    json!([post_id, id, caller]),
                )?;
            } else {
                host_call(
                    "post.update",
                    &json!({
                        "post_id": post_id,
                        "patch": { "title": title, "content": html },
                        "actor_id": caller
                    }),
                )?;
            }
            let path = host_call(
                "site.entity.path",
                &json!({ "kind": "post", "id": post_id, "post_type": "article" }),
            )
            .ok()
            .and_then(|v| v.get("path").and_then(Value::as_str).map(|s| s.to_string()))
            .unwrap_or_default();
            Ok(json!({ "post_id": post_id, "path": path, "$msg": "已分享到广场" }))
        }

        "spot_save" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let trip_id = pu64(input, "trip_id");
            let name = pstr(input, "name").trim().to_string();
            if name.is_empty() {
                return Err("请填写点位名称".to_string());
            }
            if name.chars().count() > 80 {
                return Err("点位名称不能超过 80 个字".to_string());
            }
            let lat = pf64(input, "lat");
            let lng = pf64(input, "lng");
            if !(lat >= -90.0 && lat <= 90.0) || !(lng >= -180.0 && lng <= 180.0) || (lat == 0.0 && lng == 0.0) {
                return Err("位置坐标不正确".to_string());
            }
            let visited_on = pstr(input, "visited_on").trim().to_string();
            if !valid_date(&visited_on) {
                return Err("日期格式应为 YYYY-MM-DD".to_string());
            }
            let mut mode = pstr(input, "mode").trim().to_string();
            if mode.is_empty() {
                mode = "cycling".to_string();
            }
            if mode.chars().count() > 30 {
                mode = mode.chars().take(30).collect();
            }
            let note = pstr(input, "note").trim().to_string();
            if note.chars().count() > 2000 {
                return Err("备注不能超过 2000 个字".to_string());
            }
            let country: String = pstr(input, "country").trim().chars().take(80).collect();
            let country_code: String = pstr(input, "country_code").trim().to_uppercase().chars().take(8).collect();
            let p = table_prefix()?;
            let now = now_unix();
            if id == 0 {
                if trip_id == 0 {
                    return Err("缺少行程编号".to_string());
                }
                let owner = trip_owner(trip_id)?;
                if owner != caller {
                    return Err("只能修改自己的行程".to_string());
                }
                let max_rows = query(
                    &format!("SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM {}travel_spot WHERE trip_id = ?", p),
                    json!([trip_id]),
                )?;
                let sort_order = max_rows
                    .as_array()
                    .and_then(|a| a.first())
                    .map(|r| as_u64(&r["n"])).unwrap_or(0) as i64;
                let act_text = format!("在旅行地图添加了新点位「{}」", name);
                let r = exec(
                    &format!(
                        "INSERT INTO {}travel_spot (trip_id, user_id, name, lat, lng, visited_on, mode, note, country, country_code, sort_order, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                        p
                    ),
                    json!([trip_id, caller, name, lat, lng, visited_on, mode, note, country, country_code, sort_order, now]),
                )?;
                let new_spot_id = as_u64(&r["last_insert_id"]);
                exec(&format!("UPDATE {}travel_trip SET updated_at = ? WHERE id = ?", p), json!([now, trip_id]))?;
                push_activity(caller, "travelmap_spot_created", act_text, format!("/travel/spot/{}", new_spot_id));
                return Ok(json!({ "id": new_spot_id, "$msg": "点位已添加" }));
            }
            let owner = spot_owner(id)?;
            if owner != caller {
                return Err("只能修改自己的点位".to_string());
            }
            exec(
                &format!(
                    "UPDATE {}travel_spot SET name=?, lat=?, lng=?, visited_on=?, mode=?, note=?, country=?, country_code=? WHERE id=? AND user_id=?",
                    p
                ),
                json!([name, lat, lng, visited_on, mode, note, country, country_code, id, caller]),
            )?;
            let trows = query(
                &format!("SELECT trip_id FROM {}travel_spot WHERE id = ? LIMIT 1", p),
                json!([id]),
            )?;
            if let Some(tid) = trows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["trip_id"]))
            {
                exec(&format!("UPDATE {}travel_trip SET updated_at = ? WHERE id = ?", p), json!([now, tid]))?;
            }
            Ok(json!({ "id": id, "$msg": "点位已保存" }))
        }

        "spot_delete" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let owner = spot_owner(id)?;
            if owner != caller {
                return Err("只能删除自己的点位".to_string());
            }
            let p = table_prefix()?;
            let photo_rows = query(
                &format!("SELECT id FROM {}travel_photo WHERE spot_id = ?", p),
                json!([id]),
            )?;
            for r in photo_rows.as_array().cloned().unwrap_or_default() {
                delete_photo_row(&p, as_u64(&r["id"]))?;
            }
            exec(&format!("DELETE FROM {}travel_spot WHERE id = ?", p), json!([id]))?;
            Ok(json!({ "$msg": "点位已删除" }))
        }

        "photo_add" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let spot_id = pu64(input, "spot_id");
            let owner = spot_owner(spot_id)?;
            if owner != caller {
                return Err("只能给自己的点位传照片".to_string());
            }
            let p = table_prefix()?;
            let srows = query(
                &format!("SELECT trip_id FROM {}travel_spot WHERE id = ? LIMIT 1", p),
                json!([spot_id]),
            )?;
            let trip_id = srows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["trip_id"]))
                .unwrap_or(0);
            let caption = pstr(input, "caption").trim().to_string();
            let caption: String = caption.chars().take(100).collect();
            let files = input
                .get("files")
                .and_then(Value::as_array)
                .cloned()
                .unwrap_or_default();
            if files.is_empty() {
                return Err("没有收到照片".to_string());
            }
            let photo_table = format!("{}travel_photo", p);
            let now = now_unix();
            let mut added: Vec<Value> = Vec::new();
            for f in files {
                let file_id = as_str_of(&f["id"]);
                if file_id.is_empty() {
                    continue;
                }
                let stored = host_call("upload.put", &json!({ "file": file_id, "file_type": "img" }))?;
                let upload_id = as_u64(&stored["upload_id"]);
                let url = as_str_of(&stored["url"]);
                let thumb_url = as_str_of(&stored["thumb_url"]);
                if upload_id == 0 || url.is_empty() {
                    return Err("照片存储失败".to_string());
                }
                let max_rows = query(
                    &format!("SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM {}travel_photo WHERE spot_id = ?", p),
                    json!([spot_id]),
                )?;
                let sort_order = max_rows
                    .as_array()
                    .and_then(|a| a.first())
                    .map(|r| as_u64(&r["n"])).unwrap_or(0) as i64;
                let r = exec(
                    &format!(
                        "INSERT INTO {}travel_photo (trip_id, spot_id, user_id, upload_id, url, thumb_url, caption, sort_order, created_at) VALUES (?,?,?,?,?,?,?,?,?)",
                        p
                    ),
                    json!([trip_id, spot_id, caller, upload_id, url, thumb_url, caption, sort_order, now]),
                )?;
                let row_id = as_u64(&r["last_insert_id"]);
                if row_id == 0 {
                    return Err("照片保存失败".to_string());
                }
                if let Err(err) = bind_photo(&photo_table, row_id, upload_id) {
                    let _ = exec(&format!("DELETE FROM {}travel_photo WHERE id = ?", p), json!([row_id]));
                    let _ = host_call("upload.delete", &json!({ "upload_id": upload_id }));
                    return Err(err);
                }
                added.push(json!({
                    "id": row_id,
                    "url": url,
                    "thumb_url": thumb_url,
                    "caption": caption,
                }));
            }
            exec(&format!("UPDATE {}travel_trip SET updated_at = ? WHERE id = ?", p), json!([now, trip_id]))?;
            Ok(json!({ "photos": added, "$msg": "照片已上传" }))
        }

        "photo_delete" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let p = table_prefix()?;
            let rows = query(
                &format!("SELECT user_id FROM {}travel_photo WHERE id = ? LIMIT 1", p),
                json!([id]),
            )?;
            let owner = rows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["user_id"]))
                .unwrap_or(0);
            if owner == 0 {
                return Err("照片不存在".to_string());
            }
            if owner != caller {
                return Err("只能删除自己的照片".to_string());
            }
            delete_photo_row(&p, id)?;
            Ok(json!({ "$msg": "照片已删除" }))
        }

        "page.request" => {
            let route = input.get("route").and_then(Value::as_str).unwrap_or("");
            let site_name = host_call("site.info", &json!({}))
                .ok()
                .and_then(|v| v.get("name").and_then(Value::as_str).map(|s| s.to_string()))
                .unwrap_or_else(|| "LightSNS".to_string());
            let params = input.get("params");
            let title = if route.ends_with("__u") {
                let uid = params.and_then(|x| x.get("uid")).map(as_u64).unwrap_or(0);
                let u = user_brief(uid);
                format!("{} 的旅行地图 - {}", as_str_of(&u["nickname"]), site_name)
            } else if route.ends_with("__trip") {
                let id = params.and_then(|x| x.get("id")).map(as_u64).unwrap_or(0);
                let p = table_prefix()?;
                let rows = query(
                    &format!("SELECT title, user_id FROM {}travel_trip WHERE id = ? LIMIT 1", p),
                    json!([id]),
                )?;
                if let Some(row) = rows.as_array().and_then(|a| a.first()) {
                    let u = user_brief(as_u64(&row["user_id"]));
                    format!("{} - {} 的旅行地图", as_str_of(&row["title"]), as_str_of(&u["nickname"]))
                } else {
                    format!("行程 - {}", site_name)
                }
            } else if route.ends_with("__spot") {
                let id = params.and_then(|x| x.get("id")).map(as_u64).unwrap_or(0);
                let p = table_prefix()?;
                let rows = query(
                    &format!("SELECT name, user_id FROM {}travel_spot WHERE id = ? LIMIT 1", p),
                    json!([id]),
                )?;
                if let Some(row) = rows.as_array().and_then(|a| a.first()) {
                    let u = user_brief(as_u64(&row["user_id"]));
                    format!("{} - {} 的旅行地图", as_str_of(&row["name"]), as_str_of(&u["nickname"]))
                } else {
                    format!("点位 - {}", site_name)
                }
            } else if route.ends_with("__group") {
                let id = params.and_then(|x| x.get("id")).map(as_u64).unwrap_or(0);
                let p = table_prefix()?;
                let rows = query(
                    &format!("SELECT name, user_id FROM {}travel_group WHERE id = ? LIMIT 1", p),
                    json!([id]),
                )?;
                if let Some(row) = rows.as_array().and_then(|a| a.first()) {
                    let u = user_brief(as_u64(&row["user_id"]));
                    format!("{} - {} 的旅行地图", as_str_of(&row["name"]), as_str_of(&u["nickname"]))
                } else {
                    format!("分组 - {}", site_name)
                }
            } else if route.ends_with("__about") {
                let uid = params.and_then(|x| x.get("uid")).map(as_u64).unwrap_or(0);
                let u = user_brief(uid);
                format!("{} 的旅行地图 - {}", as_str_of(&u["nickname"]), site_name)
            } else if route.ends_with("__manage") {
                format!("管理我的旅行地图 - {}", site_name)
            } else {
                format!("旅行地图 - {}", site_name)
            };
            Ok(json!({
                "title": title,
                "description": "把每次行程画在地图上：路线、途经点、照片与足迹"
            }))
        }

        "group_detail" => {
            let id = pu64(input, "id");
            if id == 0 {
                return Err("缺少分组编号".to_string());
            }
            let p = table_prefix()?;
            let rows = query(
                &format!("SELECT id, user_id, name FROM {}travel_group WHERE id = ? LIMIT 1", p),
                json!([id]),
            )?;
            let row = rows
                .as_array()
                .and_then(|a| a.first())
                .cloned()
                .ok_or_else(|| "分组不存在".to_string())?;
            let owner = as_u64(&row["user_id"]);
            if map_locked(owner, caller, &pstr(input, "pw"))? {
                return Ok(json!({
                    "locked": true,
                    "user": user_brief(owner),
                    "is_login": caller > 0,
                    "is_self": false
                }));
            }
            let trips = load_trips_for_user(owner)?;
            let mut group_trips = Vec::new();
            for t in trips.as_array().cloned().unwrap_or_default() {
                if as_u64(&t["group_id"]) == id {
                    group_trips.push(t);
                }
            }
            Ok(json!({
                "group": { "id": as_u64(&row["id"]), "name": as_str_of(&row["name"]) },
                "trips": group_trips,
                "user": user_brief(owner),
                "is_self": owner == caller,
                "is_login": caller > 0
            }))
        }

        "spot_detail" => {
            let id = pu64(input, "id");
            if id == 0 {
                return Err("缺少点位编号".to_string());
            }
            let p = table_prefix()?;
            let rows = query(
                &format!("SELECT trip_id, user_id FROM {}travel_spot WHERE id = ? LIMIT 1", p),
                json!([id]),
            )?;
            let row = rows
                .as_array()
                .and_then(|a| a.first())
                .cloned()
                .ok_or_else(|| "点位不存在".to_string())?;
            let owner = as_u64(&row["user_id"]);
            let trip_id = as_u64(&row["trip_id"]);
            if map_locked(owner, caller, &pstr(input, "pw"))? {
                return Ok(json!({
                    "locked": true,
                    "user": user_brief(owner),
                    "is_login": caller > 0,
                    "is_self": false
                }));
            }
            let trips = load_trips_for_user(owner)?;
            let mut found_trip = Value::Null;
            let mut found_spot = Value::Null;
            let mut prev = Value::Null;
            let mut next = Value::Null;
            for t in trips.as_array().cloned().unwrap_or_default() {
                if as_u64(&t["id"]) != trip_id {
                    continue;
                }
                let spots = t["spots"].as_array().cloned().unwrap_or_default();
                for (i, s) in spots.iter().enumerate() {
                    if as_u64(&s["id"]) == id {
                        found_spot = s.clone();
                        if i > 0 {
                            prev = json!({
                                "id": as_u64(&spots[i - 1]["id"]),
                                "name": as_str_of(&spots[i - 1]["name"])
                            });
                        }
                        if i + 1 < spots.len() {
                            next = json!({
                                "id": as_u64(&spots[i + 1]["id"]),
                                "name": as_str_of(&spots[i + 1]["name"])
                            });
                        }
                    }
                }
                found_trip = t.clone();
                break;
            }
            if found_spot.is_null() {
                return Err("点位不存在".to_string());
            }
            Ok(json!({
                "spot": found_spot,
                "trip": found_trip,
                "user": user_brief(owner),
                "prev": prev,
                "next": next,
                "is_self": owner == caller,
                "is_login": caller > 0
            }))
        }

        "unlock" => {
            let uid = pu64(input, "uid");
            let password = pstr(input, "password");
            if uid == 0 {
                return Err("缺少用户".to_string());
            }
            let hash = user_password_hash(uid)?;
            if hash.is_empty() {
                return Ok(json!({ "token": "" }));
            }
            if password_hash(uid, &password) != hash {
                return Err("密码不正确".to_string());
            }
            let p = table_prefix()?;
            let now = now_unix();
            let rand = host_call("random.bytes", &json!({ "length": 24 }))
                .ok()
                .and_then(|v| v.get("hex").and_then(Value::as_str).map(|s| s.to_string()))
                .unwrap_or_else(|| format!("{}", now));
            let token = sha256_hex(format!("{}:{}:{}", rand, uid, now).as_bytes());
            exec(
                &format!("INSERT INTO {}travel_unlock (token, user_id, expires_at) VALUES (?,?,?)", p),
                json!([token, uid, now + 7 * 86400]),
            )?;
            Ok(json!({ "token": token }))
        }

        "password_set" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let password = pstr(input, "password");
            let p = table_prefix()?;
            let now = now_unix();
            if password.is_empty() {
                exec(
                    &format!("DELETE FROM {}travel_setting WHERE user_id = ?", p),
                    json!([caller]),
                )?;
            } else {
                if password.chars().count() < 4 {
                    return Err("访问密码至少 4 位".to_string());
                }
                let hash = password_hash(caller, &password);
                exec(
                    &format!(
                        "INSERT INTO {}travel_setting (user_id, password_hash, updated_at) VALUES (?,?,?) ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), updated_at = VALUES(updated_at)",
                        p
                    ),
                    json!([caller, hash, now]),
                )?;
            }
            exec(
                &format!("DELETE FROM {}travel_unlock WHERE user_id = ?", p),
                json!([caller]),
            )?;
            Ok(json!({ "$msg": if password.is_empty() { "已取消访问密码" } else { "访问密码已设置" } }))
        }

        "group_save" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let name: String = pstr(input, "name").trim().chars().take(60).collect();
            if name.is_empty() {
                return Err("请填写分组名称".to_string());
            }
            let p = table_prefix()?;
            if id == 0 {
                let rows = query(
                    &format!("SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM {}travel_group WHERE user_id = ?", p),
                    json!([caller]),
                )?;
                let sort_order = rows
                    .as_array()
                    .and_then(|a| a.first())
                    .map(|r| as_u64(&r["n"]))
                    .unwrap_or(0) as i64;
                let r = exec(
                    &format!(
                        "INSERT INTO {}travel_group (user_id, name, sort_order, created_at) VALUES (?,?,?,?)",
                        p
                    ),
                    json!([caller, name, sort_order, now_unix()]),
                )?;
                Ok(json!({ "id": as_u64(&r["last_insert_id"]), "$msg": "分组已创建" }))
            } else {
                let rows = query(
                    &format!("SELECT user_id FROM {}travel_group WHERE id = ? LIMIT 1", p),
                    json!([id]),
                )?;
                let owner = rows
                    .as_array()
                    .and_then(|a| a.first())
                    .map(|r| as_u64(&r["user_id"]))
                    .unwrap_or(0);
                if owner != caller {
                    return Err("只能修改自己的分组".to_string());
                }
                exec(
                    &format!("UPDATE {}travel_group SET name = ? WHERE id = ? AND user_id = ?", p),
                    json!([name, id, caller]),
                )?;
                Ok(json!({ "id": id, "$msg": "分组已保存" }))
            }
        }

        "group_delete" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let p = table_prefix()?;
            let rows = query(
                &format!("SELECT user_id FROM {}travel_group WHERE id = ? LIMIT 1", p),
                json!([id]),
            )?;
            let owner = rows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["user_id"]))
                .unwrap_or(0);
            if owner != caller {
                return Err("只能删除自己的分组".to_string());
            }
            exec(
                &format!("UPDATE {}travel_trip SET group_id = 0 WHERE group_id = ? AND user_id = ?", p),
                json!([id, caller]),
            )?;
            exec(
                &format!("DELETE FROM {}travel_group WHERE id = ? AND user_id = ?", p),
                json!([id, caller]),
            )?;
            Ok(json!({ "$msg": "分组已删除" }))
        }

        "link_add" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let spot_id = pu64(input, "spot_id");
            let owner = spot_owner(spot_id)?;
            if owner != caller {
                return Err("只能给自己的点位添加".to_string());
            }
            let kind = pstr(input, "kind");
            let kind = if kind == "video" || kind == "article" {
                kind
            } else {
                "link".to_string()
            };
            let title: String = pstr(input, "title").trim().chars().take(100).collect();
            let url: String = pstr(input, "url").trim().chars().take(500).collect();
            if title.is_empty() {
                return Err("请填写标题".to_string());
            }
            if !(url.starts_with("http://") || url.starts_with("https://") || url.starts_with('/')) {
                return Err("请填写正确的链接地址".to_string());
            }
            let p = table_prefix()?;
            let srows = query(
                &format!("SELECT trip_id FROM {}travel_spot WHERE id = ? LIMIT 1", p),
                json!([spot_id]),
            )?;
            let trip_id = srows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["trip_id"]))
                .unwrap_or(0);
            let r = exec(
                &format!(
                    "INSERT INTO {}travel_link (trip_id, spot_id, user_id, kind, title, url, created_at) VALUES (?,?,?,?,?,?,?)",
                    p
                ),
                json!([trip_id, spot_id, caller, kind, title, url, now_unix()]),
            )?;
            Ok(json!({ "id": as_u64(&r["last_insert_id"]), "$msg": "已添加" }))
        }

        "link_delete" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let p = table_prefix()?;
            let rows = query(
                &format!("SELECT user_id FROM {}travel_link WHERE id = ? LIMIT 1", p),
                json!([id]),
            )?;
            let owner = rows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["user_id"]))
                .unwrap_or(0);
            if owner == 0 {
                return Err("链接不存在".to_string());
            }
            if owner != caller {
                return Err("只能删除自己的链接".to_string());
            }
            exec(&format!("DELETE FROM {}travel_link WHERE id = ?", p), json!([id]))?;
            Ok(json!({ "$msg": "已删除" }))
        }

        "geocode" => {
            let q = pstr(input, "q");
            geocode(&q)
        }

        "reverse_geocode" => {
            let lat = pf64(input, "lat");
            let lng = pf64(input, "lng");
            reverse_geocode(lat, lng)
        }

        "comment_add" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let spot_id = pu64(input, "spot_id");
            let body = pstr(input, "body").trim().to_string();
            if body.is_empty() {
                return Err("请填写评论内容".to_string());
            }
            let body: String = body.chars().take(500).collect();
            let body = audit_user_text(caller, &body)?;
            let body = body.trim().to_string();
            if body.is_empty() {
                return Err("请填写评论内容".to_string());
            }
            let map_owner = spot_owner(spot_id)?;
            if map_locked(map_owner, caller, &pstr(input, "pw"))? {
                return Err("该地图已加密，请先输入访问密码".to_string());
            }
            let p = table_prefix()?;
            let srows = query(
                &format!("SELECT trip_id, name FROM {}travel_spot WHERE id = ? LIMIT 1", p),
                json!([spot_id]),
            )?;
            let trip_id = srows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["trip_id"]))
                .unwrap_or(0);
            let spot_name = srows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_str_of(&r["name"]))
                .unwrap_or_default();
            let now = now_unix();
            let recent = query(
                &format!("SELECT COUNT(*) AS n FROM {}travel_comment WHERE user_id = ? AND created_at >= ?", p),
                json!([caller, now.saturating_sub(60)]),
            )?;
            let recent_n = recent
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["n"]))
                .unwrap_or(0);
            if recent_n >= 5 {
                return Err("评论太频繁，请稍后再试".to_string());
            }
            let dup = query(
                &format!(
                    "SELECT id FROM {}travel_comment WHERE user_id = ? AND body = ? AND created_at >= ? LIMIT 1",
                    p
                ),
                json!([caller, body, now.saturating_sub(30)]),
            )?;
            if dup.as_array().map(|a| !a.is_empty()).unwrap_or(false) {
                return Err("请不要重复发送相同评论".to_string());
            }
            let r = exec(
                &format!(
                    "INSERT INTO {}travel_comment (trip_id, spot_id, user_id, body, created_at) VALUES (?,?,?,?,?)",
                    p
                ),
                json!([trip_id, spot_id, caller, body, now]),
            )?;
            notify_spot_comment(spot_id, &spot_name, map_owner, caller, &body);
            let u = user_brief(caller);
            Ok(json!({
                "comment": {
                    "id": as_u64(&r["last_insert_id"]),
                    "user_id": caller,
                    "nickname": as_str_of(&u["nickname"]),
                    "avatar_url": as_str_of(&u["avatar_url"]),
                    "body": body,
                    "created_at": now
                },
                "$msg": "评论已发布"
            }))
        }

        "comment_delete" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let p = table_prefix()?;
            let rows = query(
                &format!("SELECT user_id, spot_id FROM {}travel_comment WHERE id = ? LIMIT 1", p),
                json!([id]),
            )?;
            let row = rows
                .as_array()
                .and_then(|a| a.first())
                .cloned()
                .ok_or_else(|| "评论不存在".to_string())?;
            let comment_user = as_u64(&row["user_id"]);
            let spot_id = as_u64(&row["spot_id"]);
            let spot_owner_uid = spot_owner(spot_id).unwrap_or(0);
            if caller != comment_user && caller != spot_owner_uid && !is_comment_moderator(caller) {
                return Err("只能删除自己的评论".to_string());
            }
            exec(&format!("DELETE FROM {}travel_comment WHERE id = ?", p), json!([id]))?;
            Ok(json!({ "$msg": "评论已删除" }))
        }

        "comment_report" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            if id == 0 {
                return Err("缺少评论编号".to_string());
            }
            let p = table_prefix()?;
            let rows = query(
                &format!(
                    "SELECT c.id, c.spot_id, c.user_id, c.body, COALESCE(s.name,'') AS spot_name FROM {}travel_comment c LEFT JOIN {}travel_spot s ON s.id = c.spot_id WHERE c.id = ? LIMIT 1",
                    p, p
                ),
                json!([id]),
            )?;
            let row = rows
                .as_array()
                .and_then(|a| a.first())
                .cloned()
                .ok_or_else(|| "评论不存在".to_string())?;
            if as_u64(&row["user_id"]) == caller {
                return Err("不能举报自己的评论".to_string());
            }
            let existed = query(
                &format!("SELECT id FROM {}travel_report WHERE comment_id = ? AND reporter_id = ? LIMIT 1", p),
                json!([id, caller]),
            )?;
            if existed.as_array().map(|a| !a.is_empty()).unwrap_or(false) {
                return Err("已经举报过了".to_string());
            }
            let spot_id = as_u64(&row["spot_id"]);
            let spot_name = as_str_of(&row["spot_name"]);
            let now = now_unix();
            exec(
                &format!(
                    "INSERT INTO {}travel_report (comment_id, spot_id, reporter_id, created_at) VALUES (?,?,?,?)",
                    p
                ),
                json!([id, spot_id, caller, now]),
            )?;
            let reporter = user_brief(caller);
            let nick = as_str_of(&reporter["nickname"]);
            let who = if nick.is_empty() { "有人".to_string() } else { nick };
            let excerpt: String = as_str_of(&row["body"]).chars().take(60).collect();
            let sname = if spot_name.is_empty() { "点位".to_string() } else { spot_name };
            if let Ok(holders) = host_call("auth.holders", &json!({ "permission": "comment.delete" })) {
                for h in holders.as_array().cloned().unwrap_or_default() {
                    let uid = as_u64(&h);
                    if uid == 0 || uid == caller {
                        continue;
                    }
                    let _ = host_call(
                        "notice.send",
                        &json!({
                            "user_id": uid,
                            "notice_type": "travel_map_report",
                            "content": format!("{} 举报了点位「{}」下的一条评论：{}", who, sname, excerpt),
                            "from_id": caller,
                            "target_id": spot_id,
                            "target_type": "travel_map_report",
                            "target_info": format!("点位「{}」", sname),
                            "landing_path": format!("/travel/spot/{}", spot_id)
                        }),
                    );
                }
            }
            Ok(json!({ "$msg": "已举报" }))
        }

        "photo_caption" => {
            if caller == 0 {
                return Err("请先登录".to_string());
            }
            let id = pu64(input, "id");
            let caption: String = pstr(input, "caption").trim().chars().take(100).collect();
            let p = table_prefix()?;
            let rows = query(
                &format!("SELECT user_id FROM {}travel_photo WHERE id = ? LIMIT 1", p),
                json!([id]),
            )?;
            let owner = rows
                .as_array()
                .and_then(|a| a.first())
                .map(|r| as_u64(&r["user_id"]))
                .unwrap_or(0);
            if owner == 0 {
                return Err("照片不存在".to_string());
            }
            if owner != caller {
                return Err("只能修改自己的照片".to_string());
            }
            exec(
                &format!("UPDATE {}travel_photo SET caption = ? WHERE id = ? AND user_id = ?", p),
                json!([caption, id, caller]),
            )?;
            Ok(json!({ "$msg": "说明已保存" }))
        }

        other => Err(format!("模块事件不存在：{other}")),
    }
}

export!(Module);
