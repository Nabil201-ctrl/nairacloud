/** @type {import('eslint').Linter.Config} */
module.exports = {
  extends: ["next/core-web-vitals"],
  ignorePatterns: [".next/", "node_modules/"],
  rules: {
    "react/no-unescaped-entities": "off",
  },
};
