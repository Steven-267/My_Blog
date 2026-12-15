import { defineClientConfig } from "vuepress/client";
import Journal from "./components/Journal.vue";

export default defineClientConfig({
  layouts: { Layout: Journal, BlogHome: Journal, BlogType: Journal, BlogCategory: Journal, Timeline: Journal, NotFound: Journal },
});
