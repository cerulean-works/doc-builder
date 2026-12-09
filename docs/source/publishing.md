# Publishing a project

A project publishes its docs with doc-builder's GitHub actions, called from two small workflow files of its own. This page sets them up for a project called `flock`. Replace `flock` with your project's name, which becomes the first segment of every URL.

| When | What runs | Result |
|---|---|---|
| Push to `main` or a tag, or a manual run | build, then publish to production | `docs.cerulean.works/flock/<main or tag>/` |
| A pull request is opened or updated | build, then publish to preview (skipped for fork PRs) | `docs-preview.cerulean.works/flock/pr_<N>/` and a comment on the PR |
| The PR is closed or merged | delete the preview | preview removed, comment updated |

Each of these runs as one job, so it adds one check to the commit or PR. Previews also expire 30 days after their last push.

> [!NOTE]
> The organization-wide Cloudflare setup (buckets, Worker, domains) is done once for all projects. See [Deploying doc-builder](deploying).

[How production works](production) explains what happens after these workflows run: how the version is named, what lands in R2, and when readers see it.

## Before you start

1. The docs folder is in place and builds locally. See the [Quickstart](quickstart).
2. These secrets are available to the repository, ideally as organization secrets:

   | Secret | Value |
   |---|---|
   | `DOC_BUILDER_R2_ACCESS_KEY_ID` | access key of an R2 API token with object read and write on both buckets |
   | `DOC_BUILDER_R2_SECRET_ACCESS_KEY` | its secret |
   | `CLOUDFLARE_ACCOUNT_ID` | the Cloudflare account ID |

   Only the publish and delete steps get them, and pull requests from forks never do.

## Build and publish

`.github/workflows/docs.yml`:

```yaml
name: Docs

on:
  push:
    branches: [main]
    tags: ["v*"]
  pull_request:
  # Run by hand on main, or on a tag to rebuild that version.
  workflow_dispatch:

permissions: {}

# Pull requests: the newest push wins, and docs-cleanup.yml shares the group.
# Everything else: one run per ref at a time, in push order, so an older build never
# publishes over a newer one.
concurrency:
  group: ${{ github.event_name == 'pull_request' && format('docs-pr-{0}', github.event.pull_request.number) || format('docs-{0}', github.ref) }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}

jobs:
  docs:
    name: Build and publish
    runs-on: ubuntu-24.04
    timeout-minutes: 60
    permissions:
      contents: read
      pull-requests: write # the preview comment
    steps:
      - id: build
        uses: cerulean-works/doc-builder/actions/build@main
        with:
          project: flock
          # package_path: "flock[docs]"   # what to pip install (default: the repo root)
          # not_python_module: true       # docs without autodoc
          # mock_deps: torch,triton       # heavy imports to mock during autodoc

      # Pull requests from forks get no secrets, so they build without a preview.
      - if: github.event_name != 'pull_request' || github.event.pull_request.head.repo.full_name == github.repository
        uses: cerulean-works/doc-builder/actions/publish@main
        with:
          project: flock
          version: ${{ steps.build.outputs.version }}
          r2_access_key_id: ${{ secrets.DOC_BUILDER_R2_ACCESS_KEY_ID }}
          r2_secret_access_key: ${{ secrets.DOC_BUILDER_R2_SECRET_ACCESS_KEY }}
          cloudflare_account_id: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

The publish action picks the destination from the event: production for pushes, tags and manual runs, preview (`pr_<N>`) for pull requests. On a preview it also creates or updates a single comment on the PR with the link.

To rebuild a version without pushing, for example to pick up a doc-builder fix, run the **Docs** workflow from the Actions tab: on `main`, or on a tag to rebuild that tag.

Tags become versions as they are named (`v1.2.0` → `/flock/v1.2.0/`). Once a project has a stable tag, the highest one becomes the default version that `/flock` opens. Prereleases such as `v2.0.0rc1` are listed but never become the default. Until then, `/flock` opens the `release` channel if the project publishes one, else `main`.

> [!TIP]
> Pin `@main`, or a commit SHA for reproducible builds. Pin the same ref on every action. The ref you pin also selects the doc-builder code and UI that build your docs.

## Cleaning up previews

`.github/workflows/docs-cleanup.yml` removes the preview when the PR closes. It never checks out code:

```yaml
name: Docs PR cleanup

on:
  pull_request:
    types: [closed]

permissions: {}

# Same group as docs.yml's pull request runs: closing a PR cancels a preview still
# being built or uploaded, then deletes it.
concurrency:
  group: docs-pr-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  delete:
    name: Delete preview
    # Fork PRs never get a preview.
    if: github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-24.04
    timeout-minutes: 15
    permissions:
      pull-requests: write # the preview comment
    steps:
      - uses: cerulean-works/doc-builder/actions/delete@main
        with:
          project: flock
          r2_access_key_id: ${{ secrets.DOC_BUILDER_R2_ACCESS_KEY_ID }}
          r2_secret_access_key: ${{ secrets.DOC_BUILDER_R2_SECRET_ACCESS_KEY }}
          cloudflare_account_id: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

## How previews stay safe

A preview is built from the PR's code, so publishing treats the build as untrusted:

- Only pull requests from branches of the repository itself publish a preview. Their authors can already push workflows, so running the build and the upload in one job gives them nothing new. Pull requests from forks get no secrets and only build.
- The project name and version always come from your workflow file, never from the build, and a build containing symlinks is refused.
- Previews are served from a separate domain, so a PR's JavaScript can never run on the production docs.
- Search engines are told not to index previews.

### Previews for fork PRs

If your project takes many PRs from forks and wants previews for them, use the [reusable workflows](workflows#reusable-workflows) instead. They build the PR without secrets in one workflow and publish it from a second, `workflow_run`, workflow that checks the build against the PR before uploading it. That costs about five jobs per push instead of one.

## Customizing the build

The [build action](workflows#build) also accepts:
- `path_to_docs`, if your docs aren't in `docs/source`
- `python_version`
- `pre_command`, a shell command run before the build, for example to generate files
- `version`, to override the version name

Pass the build's `version` output to the publish action, as above, so the two always agree. All inputs are listed in [Actions and workflows](workflows).
