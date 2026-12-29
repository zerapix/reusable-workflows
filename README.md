Repo for workflows we reuse in our various projects.

- [How To Use](#how-to-use)
    * [Signing in to AWS](#signing-in-to-aws)
    * [Optional SLS Deploy Features](#optional-sls-deploy-features)

# How To Use

These reusable workflows can be used in other repos under the same organization
to test and deploy code.

The workflows cover Python and JavaScript repos that deploy with Serverless. Each `all-*.yml` workflow takes
`lang: py` or `lang: js`. The `py-*.yml` workflows are short wrappers that pass `lang: py` for you.

The standard configuration in a Python/Serverless repo is this. Always call the workflows at `@z_v2`, and
pass `secrets: inherit`. Don't add a `permissions:` block: the shared workflows set their own.

Deploy To User Selectable Environment:

```yaml
# file: deploy.yml
name: Deploy
run-name: Deploy to ${{ inputs.environment }}
concurrency: deployment-${{ inputs.environment }}
on:
  workflow_dispatch:
    inputs:
      environment:
        description: Environment to deploy in.
        type: environment
        default: dev

jobs:
  reusable:
    uses: zerapix/reusable-workflows/.github/workflows/py-deploy.yml@z_v2
    secrets: inherit
    with:
      environment: ${{ inputs.environment }}
```

Workflow that runs for automatically deploying just-created release:

```yaml
# file: deploy-auto.yml
name: Deploy Automatically
on: workflow_dispatch
concurrency: deployment-dev
run-name: Auto deploy ${{ github.ref_name }} to dev
jobs:
  deploy-dev:
    uses: zerapix/reusable-workflows/.github/workflows/py-deploy.yml@z_v2
    secrets: inherit
    with:
      environment: dev
```

Create Releases:

```yaml
# file: release-create.yml
name: Release Create
run-name: Create release for pr ${{ github.event.number }}
on:
  pull_request:
    types:
      - closed
    branches:
      - main
jobs:
  reusable:
    uses: zerapix/reusable-workflows/.github/workflows/py-create-release.yml@z_v2
    secrets: inherit
```

Run Tests:

```yaml
# file: test.yml
name: Run Tests
on: [pull_request, merge_group]
jobs:
  reusable:
    uses: zerapix/reusable-workflows/.github/workflows/all-test.yml@z_v2
    secrets: inherit
    with:
      lang: py
```

Add `need-testing-db: true` under `with:` only when the tests use Postgres. `py-test.yml` and
`py-test-w-db.yml` are the old way.

With `lang: js`, `all-test.yml` runs `yarn test` and deploys a preview of the pull request. For a JavaScript
library, which has no app to deploy, add `js-library: true`. It then runs `js-test.yml` instead: the lint, format
and build scripts, then the typecheck and tests once for each version of its peer dependencies.

## Signing in to AWS

Deploys and releases sign in to AWS with a short-lived token from GitHub, so they need no stored AWS keys.
The roles live in zp-global, and its README explains them in full.

**Deploys** (`all-deploy.yml`, or `py-deploy.yml`) use zp-global's `zpGlobal-<stage>-githubDeploy` role:

- `dev` and `prs` deploy to the dev account, from any branch of this repo.
- `prod` deploys to the prod account only from this repo's `z_v2` branch, in a run for a `v` tag like
  `v1.2.3`. So deploy to prod by picking a release tag, never a branch.

**Releases** (`all-create-release.yml`, or `py-create-release.yml`) read zReleaseBot's private key from prod's
Parameter Store, through zp-global's `zpGlobal-prod-githubRelease` role. That works only from this repo's
`z_v2` branch, in a run for the `main` branch.

**What a calling repo needs:**

- Call the workflows at `@z_v2`. Releases and prod deploys refuse any other branch of this repo.
- No `permissions:` block in the calling workflow. A block without `id-token: write` stops the sign-in, and
  the shared workflows already ask for what they need.
- The org secrets `GEMFURY_DEPLOY_TOKEN` and `ZRELEASEBOT_APP_ID`, through `secrets: inherit`. No AWS keys.

**Trying a change to these workflows:** merge your branch into the `test` branch, and point a test repo, like
release-testing-py, at `@test`.

- On `test`, every reference from one of these workflows to another, or to one of this repo's actions, says
  `@test` instead of `@z_v2`. That way `py-deploy.yml@test` runs `all-deploy.yml@test`, which checks out
  this repo's actions at `@test` too, and the whole chain runs your change.
- A merge can bring in new `@z_v2` references. Change them to `@test` before pushing, and check that
  `git grep @z_v2 -- '*.yml'` on `test` finds none outside the README. Otherwise part of the run uses
  `z_v2`'s code, and a passing run proves nothing about your change.
- Tests and dev deploys work from `@test`. Releases and prod deploys don't, so those can only be tried once
  the change is on `z_v2`.

**When AWS refuses the sign-in,** the error is `Not authorized to perform sts:AssumeRoleWithWebIdentity`.
It usually means one of these:

- A prod deploy ran for a branch instead of a `v` tag.
- A release ran for a branch other than `main`.
- The repo called a workflow at a branch other than `z_v2`, like `@test`.
- The calling workflow has a `permissions:` block without `id-token: write`.

## Optional SLS Deploy Features

**Note: Don't use the optional SLS Deploy Script, instead run a script based on the serverless life events
so deploying like normal manually will still work like expected.**


~~Right before serverless/sls deploy, there is an option to run a sls-deploy-pre.sh
script.~~

~~If a script exists here in the local repo:~~

~~`.github/hooks/sls-deploy-pre.sh`~~

~~It will be executed with these environmental variables:~~

- ~~`APP_ENV`: SLS Stage / Deployment Environment~~
- ~~`AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`: To execute/deploy things if needed in aws.~~

