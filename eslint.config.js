import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'dev-dist', '.tmp-generator-test', '.superpowers', 'docs'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/tools/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '../*',
                '@/tools/*',
                '@/app/*',
                '@/registry',
                '@/registry/*',
                '@/components/*',
                '@/kit/*',
                '@/lib/*',
                '@/test/*',
                '@/index.css',
              ],
              message: 'Tools may import only from "@/kit", their own folder and npm packages.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/kit/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/app/*', '@/registry', '@/registry/*', '@/tools/*'],
              message: 'The kit must not depend on the app, the registry or tools.',
            },
          ],
        },
      ],
    },
  },
)
