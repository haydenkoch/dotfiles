import js from "@eslint/js";
import tseslint from "typescript-eslint";
export default tseslint.config(
	{ ignores: ["dist/**", "node_modules/**", "packages/storage/drizzle/**"] },
	js.configs.recommended,
	...tseslint.configs.strict,
	{
		files: ["**/*.ts", "**/*.tsx", "**/*.mts"],
		rules: {
			"@typescript-eslint/no-explicit-any": "error",
			"@typescript-eslint/consistent-type-imports": "error",
			"no-console": "error",
		},
	},
);
