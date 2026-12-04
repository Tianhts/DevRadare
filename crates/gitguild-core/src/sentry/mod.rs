pub mod secret;

use regex::Regex;
use schemars::JsonSchema;
use secret::MaskedSecret;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, JsonSchema)]
pub struct SecurityFinding {
    pub file_path: String,
    pub rule_id: String,
    pub masked_value: MaskedSecret,
    pub line_number: usize,
}

pub struct SecuritySentry {
    patterns: Vec<(&'static str, Regex)>,
}

impl Default for SecuritySentry {
    fn default() -> Self {
        Self {
            patterns: vec![
                ("GH_TOKEN", Regex::new(r"(?i)(ghp_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9_]{82})").unwrap()),
                ("API_KEY", Regex::new(r"(?i)(sk-[a-zA-Z0-9]{20,}|sk-ant-[a-zA-Z0-9]{20,})").unwrap()),
                ("PRIVATE_KEY", Regex::new(r"-----BEGIN (?:RSA )?PRIVATE KEY-----").unwrap()),
            ],
        }
    }
}

impl SecuritySentry {
    pub fn scan_file_content(&self, file_path: &str, content: &str) -> Vec<SecurityFinding> {
        let mut findings = Vec::new();

        for (line_idx, line) in content.lines().enumerate() {
            if line.len() > 1000 {
                continue; // Abaikan minified code
            }

            for (rule_id, regex) in &self.patterns {
                if let Some(mat) = regex.find(line) {
                    findings.push(SecurityFinding {
                        file_path: file_path.to_string(),
                        rule_id: rule_id.to_string(),
                        masked_value: MaskedSecret::new(mat.as_str()),
                        line_number: line_idx + 1,
                    });
                }
            }
        }

        findings
    }
}