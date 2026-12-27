#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .setup(|app| {
            #[cfg(target_os = "windows")]
            install_zoom_handler(app)?;
            #[cfg(not(target_os = "windows"))]
            let _ = app;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Treeborn failed to start");
}

// Некоторые драйверы передают жест прямо в WebView2, минуя DOM wheel.
// Возвращаем интерфейс к обычному размеру и передаём масштаб дереву.
#[cfg(target_os = "windows")]
fn install_zoom_handler(app: &tauri::App) -> tauri::Result<()> {
    use tauri::{Emitter, Manager};
    use webview2_com::ZoomFactorChangedEventHandler;
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };
    let handle = app.handle().clone();
    // Контроллер и его обработчик используются в потоке WebView2.
    window.with_webview(move |webview| unsafe {
        let handler = ZoomFactorChangedEventHandler::create(Box::new(move |sender, _| {
            if let Some(controller) = sender {
                let mut factor = 1.0;
                controller.ZoomFactor(&mut factor)?;
                if (factor - 1.0).abs() > 0.0001 {
                    controller.SetZoomFactor(1.0)?;
                    let _ = handle.emit_to("main", "treeborn-zoom", factor);
                }
            }
            Ok(())
        }));
        let mut token = 0;
        if let Err(err) = webview
            .controller()
            .add_ZoomFactorChanged(&handler, &mut token)
        {
            eprintln!("Не удалось подключить масштабирование WebView2: {err}");
        }
    })
}
