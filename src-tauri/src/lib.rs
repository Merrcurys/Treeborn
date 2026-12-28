#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![install_update])
        .plugin(tauri_plugin_updater::Builder::new().build())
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

#[tauri::command]
async fn install_update(
    app: tauri::AppHandle,
    tag: String,
    progress: tauri::ipc::Channel<i32>,
) -> Result<(), String> {
    use std::time::Duration;
    use tauri_plugin_updater::UpdaterExt;
    let updater = app
        .updater_builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(|_| "Не удалось настроить установку обновлений.")?;
    let mut update = updater
        .check()
        .await
        .map_err(
            |_| "Не удалось получить описание обновления. Проверьте подключение и повторите позже.",
        )?
        .ok_or("Новая версия уже недоступна. Проверьте обновления снова.")?;
    // Пока было открыто окно, владелец мог опубликовать другой выпуск.
    if !matches_release(&tag, &update.version, update.download_url.as_str()) {
        return Err("Выпуск изменился. Проверьте обновления снова.".into());
    }
    update.timeout = Some(Duration::from_secs(600));
    let mut received = 0u64;
    let mut last = 0;
    let bytes = update
        .download(
            |size, total| {
                received += size as u64;
                if let Some(total) = total.filter(|n| *n > 0) {
                    let percent = (received.saturating_mul(100) / total).min(100) as i32;
                    if percent > last {
                        last = percent;
                        let _ = progress.send(percent);
                    }
                }
            },
            || {},
        )
        .await
        .map_err(
            |_| "Не удалось загрузить обновление или подтвердить его подпись. Установка отменена.",
        )?;
    let _ = progress.send(101);
    update.install(bytes).map_err(
        |_| "Не удалось установить обновление. Проверьте права доступа и свободное место.",
    )?;
    // На Windows установщик NSIS сам завершает процесс и перезапускает Treeborn.
    #[cfg(not(target_os = "windows"))]
    app.restart();
    #[cfg(target_os = "windows")]
    Ok(())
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

fn matches_release(tag: &str, version: &str, url: &str) -> bool {
    tag == format!("v{version}")
        && url.starts_with(&format!(
            "https://github.com/Merrcurys/Treeborn/releases/download/{tag}/"
        ))
}

#[cfg(test)]
mod tests {
    use super::matches_release;

    #[test]
    fn update_must_match_repository_and_selected_version() {
        let url = "https://github.com/Merrcurys/Treeborn/releases/download/v1.2.3/Treeborn.exe";
        assert!(matches_release("v1.2.3", "1.2.3", url));
        assert!(!matches_release("v1.2.3", "1.2.4", url));
        assert!(!matches_release(
            "v1.2.3",
            "1.2.3",
            &url.replace("v1.2.3", "v1.2.30")
        ));
        assert!(!matches_release(
            "v1.2.3",
            "1.2.3",
            &url.replace("Merrcurys", "Other")
        ));
    }
}
