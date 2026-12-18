//! Jixen Core — Rust/WebAssembly acceleration module (wasm32-unknown-unknown)
//! Zero external crates: FIPS 46-3 3DES-ECB, streaming M3U->JSON parser, accent-folded search scorer.

use core::slice;
use std::alloc::{alloc as std_alloc, dealloc as std_dealloc, Layout};
use std::vec::Vec;

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    if len == 0 {
        return core::ptr::NonNull::<u8>::dangling().as_ptr();
    }
    let layout = match Layout::from_size_align(len, 8) {
        Ok(l) => l,
        Err(_) => return core::ptr::null_mut(),
    };
    unsafe { std_alloc(layout) }
}

#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if ptr.is_null() || len == 0 {
        return;
    }
    if let Ok(layout) = Layout::from_size_align(len, 8) {
        unsafe { std_dealloc(ptr, layout) };
    }
}

// =============================================================================
// 1. FIPS 46-3 3DES-ECB (E-D-E / D-E-D)
// =============================================================================

static IP: [u8; 64] = [
    58, 50, 42, 34, 26, 18, 10, 2, 60, 52, 44, 36, 28, 20, 12, 4,
    62, 54, 46, 38, 30, 22, 14, 6, 64, 56, 48, 40, 32, 24, 16, 8,
    57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3,
    61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7,
];

static FP: [u8; 64] = [
    40, 8, 48, 16, 56, 24, 64, 32, 39, 7, 47, 15, 55, 23, 63, 31,
    38, 6, 46, 14, 54, 22, 62, 30, 37, 5, 45, 13, 53, 21, 61, 29,
    36, 4, 44, 12, 52, 20, 60, 28, 35, 3, 43, 11, 51, 19, 59, 27,
    34, 2, 42, 10, 50, 18, 58, 26, 33, 1, 41, 9, 49, 17, 57, 25,
];

static E_TBL: [u8; 48] = [
    32, 1, 2, 3, 4, 5, 4, 5, 6, 7, 8, 9,
    8, 9, 10, 11, 12, 13, 12, 13, 14, 15, 16, 17,
    16, 17, 18, 19, 20, 21, 20, 21, 22, 23, 24, 25,
    24, 25, 26, 27, 28, 29, 28, 29, 30, 31, 32, 1,
];

static P_TBL: [u8; 32] = [
    16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10,
    2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25,
];

static PC1: [u8; 56] = [
    57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18,
    10, 2, 59, 51, 43, 35, 27, 19, 11, 3, 60, 52, 44, 36,
    63, 55, 47, 39, 31, 23, 15, 7, 62, 54, 46, 38, 30, 22,
    14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 28, 20, 12, 4,
];

static PC2: [u8; 48] = [
    14, 17, 11, 24, 1, 5, 3, 28, 15, 6, 21, 10,
    23, 19, 12, 4, 26, 8, 16, 7, 27, 20, 13, 2,
    41, 52, 31, 37, 47, 55, 30, 40, 51, 45, 33, 48,
    44, 49, 39, 56, 34, 53, 46, 42, 50, 36, 29, 32,
];

static SHIFTS: [u32; 16] = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];

static SBOX: [[u8; 64]; 8] = [
    [
        14, 4, 13, 1, 2, 15, 11, 8, 3, 10, 6, 12, 5, 9, 0, 7,
        0, 15, 7, 4, 14, 2, 13, 1, 10, 6, 12, 11, 9, 5, 3, 8,
        4, 1, 14, 8, 13, 6, 2, 11, 15, 12, 9, 7, 3, 10, 5, 0,
        15, 12, 8, 2, 4, 9, 1, 7, 5, 11, 3, 14, 10, 0, 6, 13,
    ],
    [
        15, 1, 8, 14, 6, 11, 3, 4, 9, 7, 2, 13, 12, 0, 5, 10,
        3, 13, 4, 7, 15, 2, 8, 14, 12, 0, 1, 10, 6, 9, 11, 5,
        0, 14, 7, 11, 10, 4, 13, 1, 5, 8, 12, 6, 9, 3, 2, 15,
        13, 8, 10, 1, 3, 15, 4, 2, 11, 6, 7, 12, 0, 5, 14, 9,
    ],
    [
        10, 0, 9, 14, 6, 3, 15, 5, 1, 13, 12, 7, 11, 4, 2, 8,
        13, 7, 0, 9, 3, 4, 6, 10, 2, 8, 5, 14, 12, 11, 15, 1,
        13, 6, 4, 9, 8, 15, 3, 0, 11, 1, 2, 12, 5, 10, 14, 7,
        1, 10, 13, 0, 6, 9, 8, 7, 4, 15, 14, 3, 11, 5, 2, 12,
    ],
    [
        7, 13, 14, 3, 0, 6, 9, 10, 1, 2, 8, 5, 11, 12, 4, 15,
        13, 8, 11, 5, 6, 15, 0, 3, 4, 7, 2, 12, 1, 10, 14, 9,
        10, 6, 9, 0, 12, 11, 7, 13, 15, 1, 3, 14, 5, 2, 8, 4,
        3, 15, 0, 6, 10, 1, 13, 8, 9, 4, 5, 11, 12, 7, 2, 14,
    ],
    [
        2, 12, 4, 1, 7, 10, 11, 6, 8, 5, 3, 15, 13, 0, 14, 9,
        14, 11, 2, 12, 4, 7, 13, 1, 5, 0, 15, 10, 3, 9, 8, 6,
        4, 2, 1, 11, 10, 13, 7, 8, 15, 9, 12, 5, 6, 3, 0, 14,
        11, 8, 12, 7, 1, 14, 2, 13, 6, 15, 0, 9, 10, 4, 5, 3,
    ],
    [
        12, 1, 10, 15, 9, 2, 6, 8, 0, 13, 3, 4, 14, 7, 5, 11,
        10, 15, 4, 2, 7, 12, 9, 5, 6, 1, 13, 14, 0, 11, 3, 8,
        9, 14, 15, 5, 2, 8, 12, 3, 7, 0, 4, 10, 1, 13, 11, 6,
        4, 3, 2, 12, 9, 5, 15, 10, 11, 14, 1, 7, 6, 0, 8, 13,
    ],
    [
        4, 11, 2, 14, 15, 0, 8, 13, 3, 12, 9, 7, 5, 10, 6, 1,
        13, 0, 11, 7, 4, 9, 1, 10, 14, 3, 5, 12, 2, 15, 8, 6,
        1, 4, 11, 13, 12, 3, 7, 14, 10, 15, 6, 8, 0, 5, 9, 2,
        6, 11, 13, 8, 1, 4, 10, 7, 9, 5, 0, 15, 14, 2, 3, 12,
    ],
    [
        13, 2, 8, 4, 6, 15, 11, 1, 10, 9, 3, 14, 5, 0, 12, 7,
        1, 15, 13, 8, 10, 3, 7, 4, 12, 5, 6, 11, 0, 14, 9, 2,
        7, 11, 4, 1, 9, 12, 14, 2, 0, 6, 10, 13, 15, 3, 5, 8,
        2, 1, 14, 7, 4, 10, 8, 13, 15, 12, 9, 0, 3, 5, 6, 11,
    ],
];

#[inline(always)]
fn permute_u64(src: u64, src_bits: usize, table: &[u8]) -> u64 {
    let mut out = 0u64;
    for &pos in table {
        let bit = (src >> (src_bits - pos as usize)) & 1;
        out = (out << 1) | bit;
    }
    out
}

fn make_subkeys(key8: [u8; 8]) -> [u64; 16] {
    let k64 = u64::from_be_bytes(key8);
    let cd = permute_u64(k64, 64, &PC1);
    let mut c = ((cd >> 28) & 0x0FFF_FFFF) as u32;
    let mut d = (cd & 0x0FFF_FFFF) as u32;
    let mut subkeys = [0u64; 16];
    for (r, &shift) in SHIFTS.iter().enumerate() {
        c = ((c << shift) | (c >> (28 - shift))) & 0x0FFF_FFFF;
        d = ((d << shift) | (d >> (28 - shift))) & 0x0FFF_FFFF;
        let combined = ((c as u64) << 28) | (d as u64);
        subkeys[r] = permute_u64(combined, 56, &PC2);
    }
    subkeys
}

#[inline(always)]
fn feistel(r32: u32, k48: u64) -> u32 {
    let exp48 = permute_u64(r32 as u64, 32, &E_TBL) ^ k48;
    let mut s32 = 0u32;
    for b in 0..8 {
        let g = ((exp48 >> (42 - b * 6)) & 0x3F) as usize;
        let row = ((g & 0x20) >> 4) | (g & 0x01);
        let col = (g >> 1) & 0x0F;
        let val = SBOX[b][row * 16 + col] as u32;
        s32 = (s32 << 4) | val;
    }
    permute_u64(s32 as u64, 32, &P_TBL) as u32
}

#[inline(always)]
fn des_block(block8: u64, subkeys: &[u64; 16], decrypt: bool) -> u64 {
    let ip = permute_u64(block8, 64, &IP);
    let mut l = (ip >> 32) as u32;
    let mut r = ip as u32;
    for round in 0..16 {
        let k = subkeys[if decrypt { 15 - round } else { round }];
        let f = feistel(r, k);
        let next_r = l ^ f;
        l = r;
        r = next_r;
    }
    let pre = ((r as u64) << 32) | (l as u64);
    permute_u64(pre, 64, &FP)
}

#[no_mangle]
pub extern "C" fn des3_ecb_process(
    key_ptr: *const u8,
    data_ptr: *mut u8,
    data_len: usize,
    decrypt: u32,
) -> i32 {
    if key_ptr.is_null() || data_ptr.is_null() || (data_len % 8) != 0 {
        return -1;
    }
    if data_len == 0 {
        return 0;
    }
    let key = unsafe { slice::from_raw_parts(key_ptr, 24) };
    let data = unsafe { slice::from_raw_parts_mut(data_ptr, data_len) };

    let mut k1 = [0u8; 8];
    let mut k2 = [0u8; 8];
    let mut k3 = [0u8; 8];
    k1.copy_from_slice(&key[0..8]);
    k2.copy_from_slice(&key[8..16]);
    k3.copy_from_slice(&key[16..24]);

    let sk1 = make_subkeys(k1);
    let sk2 = make_subkeys(k2);
    let sk3 = make_subkeys(k3);
    let is_dec = decrypt != 0;

    for chunk in data.chunks_exact_mut(8) {
        let mut blk = [0u8; 8];
        blk.copy_from_slice(chunk);
        let x = u64::from_be_bytes(blk);
        let y = if !is_dec {
            let a = des_block(x, &sk1, false);
            let b = des_block(a, &sk2, true);
            des_block(b, &sk3, false)
        } else {
            let a = des_block(x, &sk3, true);
            let b = des_block(a, &sk2, false);
            des_block(b, &sk1, true)
        };
        chunk.copy_from_slice(&y.to_be_bytes());
    }
    0
}

// =============================================================================
// 2. FAST M3U PARSER -> JSON
// =============================================================================

fn push_json_str(out: &mut Vec<u8>, s: &str) {
    out.push(b'"');
    for b in s.bytes() {
        match b {
            b'"' => out.extend_from_slice(b"\\\""),
            b'\\' => out.extend_from_slice(b"\\\\"),
            b'\n' => out.extend_from_slice(b"\\n"),
            b'\r' => out.extend_from_slice(b"\\r"),
            b'\t' => out.extend_from_slice(b"\\t"),
            c if c < 0x20 => {
                let hex = b"0123456789abcdef";
                out.extend_from_slice(b"\\u00");
                out.push(hex[(c >> 4) as usize]);
                out.push(hex[(c & 0x0f) as usize]);
            }
            c => out.push(c),
        }
    }
    out.push(b'"');
}

fn push_usize(out: &mut Vec<u8>, mut n: usize) {
    if n == 0 {
        out.push(b'0');
        return;
    }
    let mut buf = [0u8; 20];
    let mut idx = 0;
    while n > 0 {
        buf[idx] = b'0' + (n % 10) as u8;
        n /= 10;
        idx += 1;
    }
    while idx > 0 {
        idx -= 1;
        out.push(buf[idx]);
    }
}

fn extract_attr<'a>(attrs: &'a str, key: &str) -> &'a str {
    let bytes = attrs.as_bytes();
    let kbytes = key.as_bytes();
    if bytes.len() <= kbytes.len() + 2 {
        return "";
    }
    let mut i = 0;
    while i + kbytes.len() + 2 <= bytes.len() {
        let mut matched = true;
        for j in 0..kbytes.len() {
            if bytes[i + j].to_ascii_lowercase() != kbytes[j].to_ascii_lowercase() {
                matched = false;
                break;
            }
        }
        if matched && bytes[i + kbytes.len()] == b'=' {
            let q = bytes[i + kbytes.len() + 1];
            if q == b'"' || q == b'\'' {
                let start = i + kbytes.len() + 2;
                let mut end = start;
                while end < bytes.len() && bytes[end] != q {
                    end += 1;
                }
                if end > start && end < bytes.len() {
                    return &attrs[start..end];
                }
            }
        }
        i += 1;
    }
    ""
}

#[no_mangle]
pub extern "C" fn parse_m3u_json(
    src_ptr: *const u8,
    src_len: usize,
    out_ptr: *mut u8,
    out_cap: usize,
) -> i32 {
    if src_ptr.is_null() {
        return -1;
    }
    let src_bytes = unsafe { slice::from_raw_parts(src_ptr, src_len) };
    let text = match core::str::from_utf8(src_bytes) {
        Ok(s) => s,
        Err(_) => return -1,
    };

    let mut json = Vec::with_capacity(src_len / 2 + 64);
    json.push(b'[');

    let mut has_pending = false;
    let mut p_name = "";
    let mut p_logo = "";
    let mut p_group = "Addon";
    let mut owned_name_fallback = false;
    let mut count: usize = 0;

    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        if let Some(rest) = line.strip_prefix("#EXTINF:") {
            let comma = rest.find(',');
            let (attrs, title_raw) = match comma {
                Some(idx) => (&rest[..idx], rest[idx + 1..].trim()),
                None => (rest, ""),
            };
            p_logo = extract_attr(attrs, "tvg-logo");
            let grp = extract_attr(attrs, "group-title");
            p_group = if grp.is_empty() { "Addon" } else { grp };
            let tname = extract_attr(attrs, "tvg-name");
            p_name = if !title_raw.is_empty() {
                title_raw
            } else if !tname.is_empty() {
                tname
            } else {
                ""
            };
            owned_name_fallback = p_name.is_empty();
            has_pending = true;
        } else if let Some(grp_line) = line.strip_prefix("#EXTGRP:") {
            if has_pending && p_group == "Addon" {
                let g = grp_line.trim();
                if !g.is_empty() {
                    p_group = g;
                }
            }
        } else if !line.starts_with('#') && has_pending {
            if count > 0 {
                json.push(b',');
            }
            let idx = count + 1;
            json.extend_from_slice(b"{\"name\":");
            if owned_name_fallback {
                json.extend_from_slice(b"\"Canal ");
                push_usize(&mut json, idx);
                json.push(b'"');
            } else {
                push_json_str(&mut json, p_name);
            }
            json.extend_from_slice(b",\"logo\":");
            push_json_str(&mut json, p_logo);
            json.extend_from_slice(b",\"group\":");
            push_json_str(&mut json, p_group);
            json.extend_from_slice(b",\"isAddon\":true,\"now\":\"En vivo\",\"fav\":false,\"url\":");
            push_json_str(&mut json, line);
            json.extend_from_slice(b",\"streamUrl\":");
            push_json_str(&mut json, line);
            json.extend_from_slice(b",\"channelCode\":\"m3u_");
            push_usize(&mut json, idx);
            json.extend_from_slice(b"\",\"index\":");
            push_usize(&mut json, idx);
            json.push(b'}');

            count = idx;
            has_pending = false;
        }
    }
    json.push(b']');

    let need = json.len();
    if out_ptr.is_null() || out_cap < need {
        return -(need as i32);
    }
    let out_slice = unsafe { slice::from_raw_parts_mut(out_ptr, out_cap) };
    out_slice[..need].copy_from_slice(&json);
    need as i32
}

// =============================================================================
// 3. FAST ACCENT-FOLDED SEARCH SCORER
// =============================================================================

#[inline(always)]
fn fold_byte_utf8(b: &[u8], i: &mut usize) -> u8 {
    let ch = b[*i];
    if ch < 0x80 {
        *i += 1;
        return ch.to_ascii_lowercase();
    }
    if ch == 0xC3 && *i + 1 < b.len() {
        let nxt = b[*i + 1];
        *i += 2;
        return match nxt {
            0x80..=0x85 | 0xA0..=0xA5 => b'a',
            0x87 | 0xA7 => b'c',
            0x88..=0x8B | 0xA8..=0xAB => b'e',
            0x8C..=0x8F | 0xAC..=0xAF => b'i',
            0x91 | 0xB1 => b'n',
            0x92..=0x96 | 0xB2..=0xB6 => b'o',
            0x99..=0x9C | 0xB9..=0xBC => b'u',
            0x9D | 0xBD | 0xBF => b'y',
            _ => b' ',
        };
    }
    *i += 1;
    b' '
}

#[no_mangle]
pub extern "C" fn search_score(
    q_ptr: *const u8,
    q_len: usize,
    t_ptr: *const u8,
    t_len: usize,
) -> i32 {
    if q_ptr.is_null() || t_ptr.is_null() || q_len == 0 || t_len == 0 {
        return 0;
    }
    let qb = unsafe { slice::from_raw_parts(q_ptr, q_len) };
    let tb = unsafe { slice::from_raw_parts(t_ptr, t_len) };

    let mut qf = Vec::with_capacity(q_len);
    let mut qi = 0;
    while qi < qb.len() {
        let c = fold_byte_utf8(qb, &mut qi);
        if c > b' ' {
            qf.push(c);
        }
    }
    if qf.is_empty() {
        return 0;
    }

    let mut tf = Vec::with_capacity(t_len);
    let mut ti = 0;
    while ti < tb.len() {
        tf.push(fold_byte_utf8(tb, &mut ti));
    }

    if tf == qf {
        return 1000;
    }
    if tf.starts_with(&qf) {
        return 750;
    }
    if tf.windows(qf.len()).any(|w| w == qf.as_slice()) {
        return 500;
    }
    0
}
