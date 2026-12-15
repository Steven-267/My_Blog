import { defineClientConfig } from "vuepress/client";
import Journal from "./components/Journal.vue";
import Tradeoff from "./components/Tradeoff.vue";

export default defineClientConfig({
  enhance({ app }) {
    app.component("Tradeoff", Tradeoff);
  },
  layouts: { Layout: Journal, BlogHome: Journal, BlogType: Journal, BlogCategory: Journal, Timeline: Journal, NotFound: Journal },
});
