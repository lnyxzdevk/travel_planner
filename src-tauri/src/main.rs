// 여행 하나 = <데이터 폴더>/TripPlanner/Trips/<id>.json 하나. 화면은 dist/index.html(여행템플릿과 같은 것)이 그림
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde_json::Value;
use std::{fs, path::PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

#[derive(serde::Serialize)]
struct TripMeta {
    id: String,
    title: String,
    start: String,
}

fn trips_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let d = app.path().data_dir().map_err(|e| e.to_string())?.join("TripPlanner").join("Trips");
    fs::create_dir_all(&d).map_err(|e| e.to_string())?;
    Ok(d)
}

// id는 화면에서 오므로 파일 이름으로 쓰기 전에 글자를 제한함(../ 같은 경로 차단)
fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

fn trip_path(app: &AppHandle, id: &str) -> Result<PathBuf, String> {
    if !valid_id(id) {
        return Err("잘못된 여행 id".into());
    }
    Ok(trips_dir(app)?.join(format!("{id}.json")))
}

// 여행 HTML 파일 안의 `const EMBEDDED=...;\nlet saved=null;` 데이터를 꺼냄
fn embedded(html: &str) -> Option<String> {
    let a = html.find("const EMBEDDED=")? + "const EMBEDDED=".len();
    let rest = &html[a..];
    let json = &rest[..rest.find(";\nlet saved=null;")?];
    serde_json::from_str::<Value>(json).ok()?.is_object().then(|| json.to_string())
}

#[tauri::command]
fn list_trips(app: AppHandle) -> Result<Vec<TripMeta>, String> {
    let mut trips: Vec<TripMeta> = fs::read_dir(trips_dir(&app)?)
        .map_err(|e| e.to_string())?
        .filter_map(|e| {
            let p = e.ok()?.path();
            if p.extension()? != "json" {
                return None;
            }
            let id = p.file_stem()?.to_str()?.to_string();
            let v: Value = serde_json::from_str(&fs::read_to_string(&p).ok()?).ok()?;
            let s = |k: &str| v.get(k).and_then(Value::as_str).unwrap_or("").to_string();
            Some(TripMeta { id, title: s("title"), start: s("start") })
        })
        .collect();
    trips.sort_by(|a, b| b.start.cmp(&a.start));
    Ok(trips)
}

#[tauri::command]
fn load_trip(app: AppHandle, id: String) -> Result<String, String> {
    fs::read_to_string(trip_path(&app, &id)?).map_err(|e| e.to_string())
}

// 바뀔 때마다 불림. 임시 파일에 쓰고 바꿔치기해서 쓰다 꺼져도 원래 파일은 남음
#[tauri::command]
fn save_trip(app: AppHandle, id: String, state: String) -> Result<(), String> {
    if !serde_json::from_str::<Value>(&state).map(|v| v.is_object()).unwrap_or(false) {
        return Err("여행 데이터가 아님".into());
    }
    let p = trip_path(&app, &id)?;
    let tmp = p.with_extension("json.tmp");
    fs::write(&tmp, state).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &p).map_err(|e| e.to_string())
}

// 지우지 않고 휴지통으로 보냄. 실수해도 휴지통에서 되살릴 수 있음
#[tauri::command]
async fn delete_trip(app: AppHandle, id: String, title: String) -> Result<bool, String> {
    let p = trip_path(&app, &id)?;
    let name = if title.is_empty() { "이름 없는 여행".to_string() } else { title };
    let ok = app
        .dialog()
        .message("휴지통에서 되살릴 수 있어요.")
        .title(format!("“{name}” 여행을 휴지통으로 옮길까요?"))
        .kind(MessageDialogKind::Warning)
        .buttons(MessageDialogButtons::OkCancelCustom("휴지통으로 이동".into(), "취소".into()))
        .blocking_show();
    if !ok {
        return Ok(false);
    }
    trash::delete(&p).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
async fn import_html(app: AppHandle) -> Result<Option<String>, String> {
    let Some(f) = app.dialog().file().add_filter("여행 HTML", &["html", "htm"]).blocking_pick_file() else {
        return Ok(None);
    };
    let html = fs::read_to_string(f.into_path().map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
    let Some(json) = embedded(&html) else {
        app.dialog().message("여행 일정 HTML 파일만 가져올 수 있어요.").title("여행 파일이 아니라 가져오지 못했어요").blocking_show();
        return Ok(None);
    };
    let id = uuid::Uuid::new_v4().to_string().to_uppercase();
    fs::write(trip_path(&app, &id)?, json).map_err(|e| e.to_string())?;
    Ok(Some(id))
}

#[tauri::command]
async fn export_html(app: AppHandle, src: String, name: String) -> Result<bool, String> {
    let Some(f) = app.dialog().file().set_file_name(&name).add_filter("HTML 파일", &["html"]).blocking_save_file() else {
        return Ok(false);
    };
    fs::write(f.into_path().map_err(|e| e.to_string())?, src).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

// 맥 메뉴 막대. 앱 몫이 아닌 명령은 id를 화면에 "menu" 이벤트로 넘김
#[cfg(target_os = "macos")]
fn mac_menu(app: &AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem as P, Submenu};
    let item = |id: &str, text: &str, key: &str| MenuItem::with_id(app, id, text, true, Some(key));
    Menu::with_items(app, &[
        &Submenu::with_items(app, "여행 일정", true, &[
            &P::about(app, Some("여행 일정에 관하여"), None)?,
            &P::separator(app)?,
            &P::hide(app, Some("여행 일정 가리기"))?,
            &P::hide_others(app, Some("기타 가리기"))?,
            &P::show_all(app, Some("모두 보기"))?,
            &P::separator(app)?,
            &P::quit(app, Some("여행 일정 종료"))?,
        ])?,
        &Submenu::with_items(app, "파일", true, &[
            &item("new", "새 여행", "CmdOrCtrl+N")?,
            &item("import", "여행 HTML 가져오기…", "CmdOrCtrl+O")?,
            &item("export", "HTML로 내보내기…", "CmdOrCtrl+Shift+E")?,
            &P::separator(app)?,
            &item("print", "인쇄…", "CmdOrCtrl+P")?,
            &P::close_window(app, Some("윈도우 닫기"))?,
        ])?,
        &Submenu::with_items(app, "편집", true, &[
            // 일정 되돌리기와 입력칸 되돌리기를 화면에서 가름
            &item("undo", "실행 취소", "CmdOrCtrl+Z")?,
            &P::redo(app, Some("실행 복귀"))?,
            &P::separator(app)?,
            &P::cut(app, Some("오려두기"))?,
            &P::copy(app, Some("복사하기"))?,
            &P::paste(app, Some("붙여넣기"))?,
            &P::select_all(app, Some("전체 선택"))?,
        ])?,
        &Submenu::with_items(app, "보기", true, &[
            &item("toggle", "여행 목록 접기/펴기", "Ctrl+Cmd+S")?,
            &P::fullscreen(app, Some("전체 화면"))?,
        ])?,
        &Submenu::with_items(app, "윈도우", true, &[&P::minimize(app, Some("최소화"))?, &P::maximize(app, Some("확대/축소"))?])?,
    ])
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![list_trips, load_trip, save_trip, delete_trip, import_html, export_html, print_page])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                use tauri::Emitter;
                app.set_menu(mac_menu(app.handle())?)?;
                app.on_menu_event(|app, e| {
                    let _ = app.emit("menu", e.id().0.as_str());
                });
            }
            let _ = app;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("앱을 시작하지 못했어요");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn id_blocks_paths() {
        assert!(valid_id("3BA057FE-255A-4913-87AB-ECBB5F0307BB"));
        assert!(!valid_id("../x"));
        assert!(!valid_id("a/b"));
        assert!(!valid_id(""));
    }

    #[test]
    fn reads_embedded_data() {
        let html = "<script>const FILE_ID='f1';\nconst EMBEDDED={\"title\":\"a;b\"};\nlet saved=null;</script><script>const x=\"const EMBEDDED=\"+d+\";\\nlet saved=null;\"</script>";
        assert_eq!(embedded(html).as_deref(), Some("{\"title\":\"a;b\"}"));
        assert_eq!(embedded("<p>no</p>"), None);
        assert_eq!(embedded("const EMBEDDED=[1];\nlet saved=null;"), None);
    }
}
