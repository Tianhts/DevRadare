import os
import lizard
from github import Github, Auth
from schema import RepoMetrics

def audit_repository(repo_full_name: str, github_token: str = None) -> RepoMetrics:
    auth = Auth.Token(github_token) if github_token else None
    gh = Github(auth=auth)
    repo = gh.get_repo(repo_full_name)
    
    tree = repo.get_git_tree(repo.default_branch, recursive=True).tree
    paths = [item.path.lower() for item in tree]
    
    has_ci = any(".github/workflows" in p or ".gitlab-ci" in p for p in paths)
    has_tests = any("test" in p or "spec" in p for p in paths)
    
    target_extensions = ('.py', '.go', '.js', '.ts')
    source_files = [item for item in tree if item.path.endswith(target_extensions)][:5]
    
    total_ccn, max_ccn, high_complexity, count = 0, 0, 0, 0
    for file_item in source_files:
        try:
            content = repo.get_contents(file_item.path).decoded_content.decode('utf-8')
            analysis = lizard.analyze_file.analyze_source_code(file_item.path, content)
            for func in analysis.function_list:
                total_ccn += func.cyclomatic_complexity
                if func.cyclomatic_complexity > max_ccn:
                    max_ccn = func.cyclomatic_complexity
                if func.cyclomatic_complexity > 15:
                    high_complexity += 1
                count += 1
        except Exception:
            continue
            
    avg_ccn = round(total_ccn / count, 2) if count > 0 else 1.0

    commits = list(repo.get_commits()[:20])
    prefixes = ("feat:", "fix:", "refactor:", "docs:", "test:", "chore:")
    conv_commits = sum(1 for c in commits if c.commit.message.lower().startswith(prefixes))
    conv_ratio = round(conv_commits / len(commits), 2) if commits else 0.0

    return RepoMetrics(
        repo_name=repo.name,
        primary_language=repo.language or "Python",
        total_files_analyzed=len(source_files),
        avg_ccn=avg_ccn,
        max_ccn=max_ccn,
        high_complexity_funcs=high_complexity,
        has_ci=has_ci,
        has_tests=has_tests,
        conventional_commit_ratio=conv_ratio
    )
