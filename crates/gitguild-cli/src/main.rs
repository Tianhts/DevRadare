use clap::{Parser, Subcommand};
use gitguild_core::sentry::SecuritySentry;
use std::fs;
use std::path::Path;
use walkdir::WalkDir;

#[derive(Parser)]
#[command(name = "gitguild")]
#[command(about = "GitGuild - High Performance Code Quality & Security Bureau")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Scan folder lokal secara deterministik (Meja 2: Security Sentry)
    ScanSecurity {
        #[arg(short, long, default_value = ".")]
        path: String,
    },
}

fn main() {
    let cli = Cli::parse();

    match &cli.command {
        Commands::ScanSecurity { path } => {
            let sentry = SecuritySentry::default();
            let root = Path::new(path);

            println!("🛡️ Menjalankan Security Sentry pada: {}", root.display());

            let mut total_findings = 0;

            for entry in WalkDir::new(root)
                .into_iter()
                .filter_entry(|e| {
                    let name = e.file_name().to_string_lossy();
                    name != ".git" && name != "node_modules" && name != "target" && name != "venv"
                })
                .filter_map(|e| e.ok())
            {
                if entry.file_type().is_file() {
                    let path_str = entry.path().to_string_lossy();
                    if let Ok(content) = fs::read_to_string(entry.path()) {
                        let findings = sentry.scan_file_content(&path_str, &content);
                        for f in findings {
                            println!(
                                "  [TEMUAN] {} di {}:{} -> Nilai: {}",
                                f.rule_id, f.file_path, f.line_number, f.masked_value
                            );
                            total_findings += 1;
                        }
                    }
                }
            }

            println!("\nSelesai: Ditemukan {} temuan keamanan.", total_findings);
        }
    }
}