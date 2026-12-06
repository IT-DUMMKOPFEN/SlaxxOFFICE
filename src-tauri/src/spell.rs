// SlaxxOFFICE – spell checking with spellbook (Hunspell-compatible, pure Rust).
// Dictionaries: wooorm/dictionaries (each with its own license, see dictionaries/*/license).
use std::panic::{catch_unwind, AssertUnwindSafe};

pub use spellbook::Dictionary;

/// Parse a dictionary. Malformed .dic lines are skipped (like Hunspell does) instead of failing.
pub fn load(aff: &str, dic: &str) -> Result<Dictionary, String> {
    let (aff, dic) = fix_zero_flag(aff, dic);
    let (aff, dic) = (aff.as_str(), dic.as_str());
    let mut lines: Vec<&str> = dic.lines().collect();
    for _ in 0..200 {
        let joined = lines.join("\n");
        let res = catch_unwind(AssertUnwindSafe(|| Dictionary::new(aff, &joined)));
        match res {
            Ok(Ok(d)) => return Ok(d),
            Ok(Err(e)) => {
                let is_dic = format!("{:?}", e.source).contains("Dic");
                match (is_dic, e.line_number) {
                    (true, Some(n)) if n >= 1 && n <= lines.len() && n > 1 => {
                        lines.remove(n - 1);
                    }
                    _ => return Err(e.to_string()),
                }
            }
            Err(_) => return Err("dictionary parser crashed".into()),
        }
    }
    Err("too many malformed lines".into())
}

pub fn check(d: &Dictionary, word: &str) -> bool {
    catch_unwind(AssertUnwindSafe(|| d.check(word))).unwrap_or(true)
}

pub fn suggest(d: &Dictionary, word: &str) -> Vec<String> {
    catch_unwind(AssertUnwindSafe(|| {
        let mut out = Vec::new();
        d.suggest(word, &mut out);
        out
    }))
    .unwrap_or_default()
}

/// Some dictionaries (e.g. Turkish) use the numeric flag 0, which spellbook rejects.
/// Rename it to an unused number in both files.
fn fix_zero_flag(aff: &str, dic: &str) -> (String, String) {
    let numeric = aff.lines().any(|l| l.trim() == "FLAG num");
    let uses_zero = aff.lines().any(|l| l.starts_with("SFX 0 ") || l.starts_with("PFX 0 "));
    if !numeric || !uses_zero {
        return (aff.to_string(), dic.to_string());
    }
    const NEW: &str = "65000";
    let map_flags = |flags: &str| -> String {
        flags.split(',').map(|f| if f == "0" { NEW } else { f }).collect::<Vec<_>>().join(",")
    };
    let aff_out: Vec<String> = aff
        .lines()
        .map(|l| {
            if !(l.starts_with("SFX ") || l.starts_with("PFX ")) {
                return l.to_string();
            }
            let mut parts: Vec<String> = l.split_whitespace().map(|s| s.to_string()).collect();
            if parts.len() > 1 && parts[1] == "0" {
                parts[1] = NEW.into();
            }
            // affix continuation flags: "add/flags"
            if parts.len() > 3 {
                if let Some((w, f)) = parts[3].clone().split_once('/') {
                    parts[3] = format!("{}/{}", w, map_flags(f));
                }
            }
            parts.join(" ")
        })
        .collect();
    let dic_out: Vec<String> = dic
        .lines()
        .map(|l| {
            // word/flags[ morphology]
            let (head, tail) = match l.find(|c: char| c == ' ' || c == '\t') {
                Some(i) => (&l[..i], &l[i..]),
                None => (l, ""),
            };
            match head.rsplit_once('/') {
                Some((w, f)) if !w.is_empty() => format!("{}/{}{}", w, map_flags(f), tail),
                _ => l.to_string(),
            }
        })
        .collect();
    (aff_out.join("\n"), dic_out.join("\n"))
}
