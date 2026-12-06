// ESLint 設定（v1.0）— 只開「真係會捉到 bug」嘅規則集
//
// 範圍刻意收窄：react-hooks（stale closure／漏 dep）＋ jsx-a11y（無障礙 id／label）
// ＋ 基本正確性。**唔**開格式規則（格式交畀 Prettier），避免一次過幾千個 style 警告。
// 未開 typescript：呢個 repo 係純 JS；型別用 // @ts-check 逐步加（見 src/data、src/lib）。
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';

/** 呢啲檔案係 generated／第三方原封不動抄入，唔應該 lint */
const IGNORES = [
  'dist/**',
  'node_modules/**',
  'index.html',
  'public/store_gate_v1.0.js', // 由真理倉模板原封不動抄入（whitelist.test.mjs 驗 SHA-256）
  'tools/drawscout_decoder_v1.0.html',
];

export default [
  { ignores: IGNORES },
  js.configs.recommended,
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser },
    },
    plugins: { react, 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      // JSX 用到嘅 component／變數要算「有用」（否則每個 <Foo/> 都被當未用）
      'react/jsx-uses-vars': 'error',
      'react/jsx-uses-react': 'off',
      'react/react-in-jsx-scope': 'off', // Vite 用 automatic runtime
      'react/jsx-key': 'error', // 漏 key = 列表更新錯位（徽章格仔最易中）
      // JSX 大寫識別碼未定義（no-undef 捉唔到）→ 搬檔／漏 import 即刻爆
      'react/jsx-no-undef': 'error',
      // 會引致「設定冇更新／章戴錯位置」嘅一整類 bug
      ...reactHooks.configs.recommended.rules,
      // #8 就係呢條會捉到：aria-labelledby 要指向存在、同語言無關嘅 id
      'jsx-a11y/aria-proptypes': 'error',
      'jsx-a11y/aria-role': 'error',
      'jsx-a11y/role-has-required-aria-props': 'error',
      'jsx-a11y/role-supports-aria-props': 'error',
      'jsx-a11y/label-has-associated-control': 'warn',
      'jsx-a11y/no-noninteractive-tabindex': 'warn',
      // 正確性
      'no-undef': 'error',
      'no-unused-vars': ['warn', { args: 'after-used', ignoreRestSiblings: true, varsIgnorePattern: '^_' }],
      'no-constant-binary-expression': 'error',
      'no-self-compare': 'error',
      'no-template-curly-in-string': 'warn',
      eqeqeq: ['warn', 'smart'],
    },
  },
  {
    files: ['tests/**/*.mjs', 'scripts/**/*.mjs', 'api/**/*.js', 'src/**/*.mjs', 'tools/lock_old.js', 'tools/tuck_preview.mjs', 'tools/build_new_rules.mjs'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-empty': ['warn', { allowEmptyCatch: true }] },
  },
  {
    // 比對頁（瀏覽器 ES module；唔經 Vite bundle）
    files: ['compare/**/*.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    files: ['src/lib/scout_watermark_codec_v1.0.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
