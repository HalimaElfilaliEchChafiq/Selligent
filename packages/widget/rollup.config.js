import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import typescript from '@rollup/plugin-typescript';
import replace from '@rollup/plugin-replace';
import terser from '@rollup/plugin-terser';

const production = !process.env.ROLLUP_WATCH;

export default {
  input: 'src/widget.ts',
  output: {
    file: 'dist/widget.js',
    format: 'iife',
    name: 'SelligentWidget',
    sourcemap: !production,
  },
  plugins: [
    replace({
      preventAssignment: true,
      'process.env.NODE_ENV': JSON.stringify(production ? 'production' : 'development'),
    }),
    resolve({
      browser: true,
      preferBuiltins: false,
    }),
    commonjs(),
    typescript({
      tsconfig: './tsconfig.json',
      sourceMap: !production,
    }),
    production &&
      terser({
        compress: {
          drop_console: false, // keep console.warn for widget errors
          drop_debugger: true,
          passes: 2,
          pure_funcs: ['console.log', 'console.debug'],
        },
        mangle: { toplevel: true },
        format: { comments: false },
      }),
  ].filter(Boolean),
};
