# Actions and workflows

Projects publish with three composite actions, `cerulean-works/doc-builder/actions/<name>@<ref>`, run as steps of their own jobs. [Publishing a project](publishing) shows them wired together. The ref you pin selects the doc-builder code and UI used, so pin the same ref on all three.

## build[[build]]

Builds one version with `doc-builder build --html` into `build_dir/<project>/<version>/` in the workspace. It holds no secrets.

| Input | Default | Meaning |
|---|---|---|
| `project` | required | Project name, the first URL segment. |
| `version` | `pr_<N>` on pull requests, the tag on tag pushes, else `main` | Version to build. |
| `source_ref` | triggering commit | Source branch, tag or commit to build. Ignored on pull requests, which always build the PR's head commit. |
| `path_to_docs` | `<repo name>/docs/source` | Docs folder, relative to the workspace. The repository is checked out into a folder named after it. |
| `package_path` | `<repo name>` | What to `pip install`, extras allowed (`flock[docs]`). |
| `python_version` | `3.14` | Python for the build. |
| `not_python_module` | `false` | Skip installing the package and autodoc. |
| `no_deps` | `false` | Install the package with `--no-deps` (pair with `mock_deps` and `pre_command` to skip heavy runtime dependencies). |
| `mock_deps` | empty | Modules to mock during autodoc. |
| `version_tag_suffix` | `src/` | Path after the commit in source links (`…/blob/<sha>/src/…`). Set it to `""` when the package sits at the repository root. |
| `pre_command` | empty | Shell command run in the build environment before building. |
| `repo` | the calling repository | `owner/name` to check out and link to. |
| `site_url` | `https://docs.cerulean.works` | Origin for `llms.txt` on non-PR builds. |
| `preview_site_url` | `https://docs-preview.cerulean.works` | Origin for `llms.txt` on PR builds. |
| `upload_artifact` | `false` | Also upload `build_dir/` as the `docs-build` artifact. |

| Output | Meaning |
|---|---|
| `version` | The version that was built. Pass it to `publish`. |
| `commit` | The commit that was built. |
| `build_dir` | `build_dir`, the folder holding `<project>/<version>/`. |

The repository is checked out into a folder named after it, and doc-builder itself into `_doc-builder`, both in the workspace.

### Rebuild a release with the current theme

Doc-builder's **Docs** workflow accepts a `release_version` when run manually. Select `main` as the workflow branch and enter an existing tag such as `v0.1.0`. It rebuilds that tag's documentation with the builder and theme from `main`, then publishes back to the same versioned URL. Leaving the field empty preserves the usual behavior.

Rebuilding `main` alone does not update released versions. The default docs URL opens the highest stable release, so rebuild that release as well when updating its theme. Running the workflow on the old tag itself uses the old builder too.

## publish[[publish]]

Uploads a build to R2. Give the job a [concurrency group](publishing#build-and-publish) so only one publish of a version runs at a time.

| Input | Default | Meaning |
|---|---|---|
| `project` | required | Must match the build's `project`. |
| `environment` | `preview` on pull requests, else `production` | Where to publish. |
| `version` | the tag on tag pushes, else `main` | Production only: pass the build's `version` output. A preview is always `pr_<N>`. |
| `build_dir` | `build_dir` | Folder holding `<project>/<version>/`. |
| `pr_number` | the triggering pull request | Preview only. |
| `commit` | the PR head on pull requests, else the triggering commit | Recorded on the version marker. |
| `site_url` | `https://docs.cerulean.works` | Used in the run summary. |
| `preview_site_url` | `https://docs-preview.cerulean.works` | Used in the PR comment. |
| `r2_access_key_id`, `r2_secret_access_key` | required | R2 API token with object read and write: the organization secrets `DOC_BUILDER_R2_ACCESS_KEY_ID` and `DOC_BUILDER_R2_SECRET_ACCESS_KEY`. |
| `cloudflare_account_id` | required | The organization secret `CLOUDFLARE_ACCOUNT_ID`. |
| `github_token` | `github.token` | Used for the PR comment; needs `pull-requests: write`. |

**Production** uploads to `cerulean-docs` in this order:
1. Scripts and other assets.
2. Pages.
3. The project's title and description, from `main` only, or from the first version a project ever publishes.
4. The version marker. This is the moment the version appears in the version list.
5. Files the new build no longer has are deleted. Old script chunks are kept, so readers with a page already open keep working.

**Preview** uploads to `cerulean-docs-preview` and creates or updates a single comment on the PR with the preview link. Every file is re-uploaded, so the 30-day expiry restarts on each push. It refuses builds that contain symlinks.

## delete[[delete]]

Removes a PR's preview: first its version marker, then its files. It also edits the preview comment to say the preview was removed. Run it when the PR closes. It never checks out code.

| Input | Default | Meaning |
|---|---|---|
| `project` | required | Project name. |
| `pr_number` | the triggering pull request | |

It takes the same three secrets and `github_token` as `publish`.

## Reusable workflows[[reusable-workflows]]

`cerulean-works/doc-builder/.github/workflows/<file>@<ref>` wraps the actions for projects that want previews of pull requests from forks. The build runs without secrets in one workflow, and the preview is published from a second workflow, triggered by `workflow_run`, which never runs the PR's code and checks the build against the PR first:

- The PR number and commit stored in the artifact must be well-formed. They must also match an **open** PR whose head is exactly the commit that was built.
- The project name always comes from the calling workflow, never from the artifact.

| Workflow | Inputs | Use |
|---|---|---|
| `build_docs.yml` | the [build](#build) inputs | Builds and uploads the `docs-build` artifact. Call it on `pull_request`, and on push before `publish_docs.yml`. |
| `publish_docs.yml` | `project`, `environment` (`production` or `preview`, required), `version`, `site_url`, `preview_site_url`, and the three secrets as `secrets:` | Production: call it after `build_docs.yml` in the same workflow. Preview: call it from a `workflow_run` workflow triggered by the PR build. |
| `delete_pr_docs.yml` | `project`, `pr_number`, and the three secrets | Call it from `pull_request_target: types: [closed]`. |

Each job of a reusable workflow shows as its own check, so this setup adds about five checks per push where the actions add one.
