import nextVitals from "eslint-config-next/core-web-vitals";

const projectConfig = [
  ...nextVitals,
  {
    ignores: ["legacy-static/**", "data/**", "scripts/**"]
  }
];

export default projectConfig;
