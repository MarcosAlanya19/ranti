import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import prettier from 'eslint-config-prettier';
import importX from 'eslint-plugin-import-x';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';

// Deep relative imports are banned repo-wide in favor of the "@/" alias
// (see tsconfig.app.json / vite.config.ts). Two or more "../" segments are
// disallowed; same-folder ("./x") or one-level-up ("../domain", "../hooks")
// imports within the same feature/module are still allowed for cohesion.
const noDeepRelativeImports = {
  group: ['../../*'],
  message:
    'Deep relative imports ("../../" or deeper) are banned — use the "@/" path alias instead (e.g. "@/shared/constants").',
};

// sonner may only be imported by its wrapper (src/shared/services/toast.ts) —
// see the override below that lifts this ban for that one file.
const noDirectSonnerImport = {
  name: 'sonner',
  message: "Import 'notify' from '@/shared/services/toast' instead of 'sonner' directly.",
};

// currency.js may only be imported by its wrapper (src/shared/money/money.ts) —
// see the override below that lifts this ban for that one file.
const noDirectCurrencyJsImport = {
  name: 'currency.js',
  message: "Import the money helpers from '@/shared/money' instead of 'currency.js' directly.",
};

// `new Date()` may only be constructed inside its wrapper
// (src/shared/datetime/datetime.ts) — see the overrides below that lift this
// ban for that one file and for test files (fixture dates).
const noNewDateExpression = {
  selector: "NewExpression[callee.name='Date']",
  message: "Use 'nowIso' (or another helper) from '@/shared/datetime' instead of constructing 'new Date()' directly.",
};

// Feature folders under src/features/. Used to build the cross-feature
// isolation zones below (each feature may only be reached from outside
// through one of its barrel (index.ts) files).
const FEATURES = [
  'sales',
  'inventory',
  'alerts',
  'auth',
  'dashboard',
  'products',
  'categories',
  'profile',
];

const crossFeatureZones = FEATURES.map((feature) => ({
  target: `./src/features/${feature}/**`,
  from: FEATURES.filter((other) => other !== feature).map((other) => `./src/features/${other}/**`),
  except: ['**/index.ts'],
  message:
    `features/${feature}/** may not import another feature's internals directly — cross-feature ` +
    'imports must go through that feature\'s public barrel (an index.ts) (PROJECT_SPEC.md section 6).',
}));

export default tseslint.config(
  // supabase/functions runs on Deno (npm: imports, Deno globals), not in this app.
  { ignores: ['dist', 'dev-dist', 'supabase/functions'] },
  {
    extends: [
      js.configs.recommended,
      ...tseslint.configs.recommended,
      importX.flatConfigs.recommended,
      importX.flatConfigs.typescript,
    ],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    settings: {
      // Lets import-x/order treat "@/**" as the "internal" group without
      // needing extra pathGroups config.
      'import-x/internal-regex': '^@/',
      // Resolves the "@/" alias (and plain relative imports) to real files
      // using tsconfig.app.json's paths mapping. Without this, import-x/
      // no-restricted-paths silently skips every "@/..." import: it can only
      // enforce a zone once it has resolved the import to an absolute path.
      'import-x/resolver-next': [createTypeScriptImportResolver({ project: './tsconfig.app.json' })],
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],

      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        // Merge `import type` bindings into the value import from the same
        // module (e.g. `import { foo, type Bar } from 'x'`) instead of a
        // separate statement, so this plays nicely with import-x/no-duplicates.
        { fixStyle: 'inline-type-imports' },
      ],

      'no-console': ['warn', { allow: ['warn', 'error'] }],

      'import-x/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', ['parent', 'sibling', 'index']],
          'newlines-between': 'never',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
      'import-x/no-duplicates': 'error',

      'no-restricted-imports': [
        'error',
        {
          patterns: [noDeepRelativeImports],
          paths: [noDirectSonnerImport, noDirectCurrencyJsImport],
        },
      ],

      'no-restricted-syntax': ['error', noNewDateExpression],

      // Encodes the layer dependency rule from docs/PROJECT_SPEC.md section 6:
      //   components -> hooks -> domain + repository -> lib
      // plus feature isolation (a feature only talks to its own repository).
      'import-x/no-restricted-paths': [
        'error',
        {
          zones: [
            {
              // domain/ is pure business logic: no lib/ (PowerSync/Supabase),
              // no components/hooks. src/shared/constants/**, src/shared/money/**,
              // and src/shared/datetime/** stay reachable because none is listed
              // as a "from" here.
              target: './src/features/*/domain/**',
              from: ['./src/lib/**', './src/features/*/components/**', './src/features/*/hooks/**'],
              message:
                'domain/ must stay pure business logic — it must not import from lib/ (PowerSync/Supabase) ' +
                'or from components/hooks. Only src/shared/constants/**, src/shared/money/**, and ' +
                'src/shared/datetime/** are allowed as cross-layer dependencies (PROJECT_SPEC.md section 6).',
            },
            {
              target: './src/shared/**',
              from: ['./src/features/**', './src/app/**'],
              message:
                'shared/ is a dependency-free layer: it must not import from features/ or app/.',
            },
            {
              target: './src/lib/**',
              from: ['./src/features/**', './src/shared/**', './src/app/**'],
              message: 'lib/ is the bottom layer: it must not import from features/, shared/, or app/.',
            },
            {
              // Only a feature's own repository.ts (and lib/ itself, matched
              // below) may import lib/ directly — components and hooks must
              // go through the repository instead.
              //
              // src/app/** is deliberately NOT in this list: it's the
              // composition root, not a feature. There is no repository.ts
              // equivalent at that layer, and inventing one just to satisfy
              // this rule would add indirection with no benefit. app/
              // wiring lib/ directly is how SystemProvider.tsx installs the
              // PowerSync context/connector (PROJECT_SPEC.md section 8) —
              // the ban here targets feature components/hooks bypassing
              // their repository, not the app shell.
              target: [
                './src/features/*/components/**',
                './src/features/*/hooks/**',
                './src/features/*/context/**',
                './src/features/*/constants.ts',
              ],
              from: './src/lib/**',
              message:
                "Only a feature's repository.ts (and src/lib/** itself) may import from src/lib/** — " +
                'components and hooks must go through the repository (PROJECT_SPEC.md section 6).',
            },
            ...crossFeatureZones,
          ],
        },
      ],
    },
  },
  {
    // domain/ must stay pure: no React, on top of the repo-wide rules above.
    // Flat config replaces (not merges) a rule per matching file, so the
    // deep-relative-import ban is repeated here alongside the React ban.
    files: ['src/features/*/domain/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [noDeepRelativeImports],
          paths: [
            {
              name: 'react',
              message: 'domain/ must be pure and framework-agnostic — it must not import React (PROJECT_SPEC.md section 6).',
            },
            {
              name: 'react-dom',
              message: 'domain/ must be pure and framework-agnostic — it must not import react-dom (PROJECT_SPEC.md section 6).',
            },
            noDirectCurrencyJsImport,
          ],
        },
      ],
    },
  },
  {
    // The one file allowed to import 'sonner' directly — lifts the repo-wide
    // ban above back down to just the deep-relative-import rule.
    files: ['src/shared/services/toast.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noDeepRelativeImports] }],
    },
  },
  {
    // The one file allowed to import 'currency.js' directly — lifts the
    // repo-wide ban above back down to just the deep-relative-import rule.
    files: ['src/shared/money/money.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [noDeepRelativeImports] }],
    },
  },
  {
    // The one file allowed to construct 'new Date()' — lifts the repo-wide
    // no-restricted-syntax ban above. Flat config replaces (not merges) a
    // rule per matching file, so this override must re-declare the rule as
    // "off" rather than rely on the repo-wide block being skipped.
    files: ['src/shared/datetime/datetime.ts'],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
  {
    // Tests may construct 'new Date()' directly to build fixture instants —
    // lifts the repo-wide no-restricted-syntax ban for test files only.
    files: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
  prettier,
);
