import { defineClientConfig } from "vuepress/client";
import { defineAsyncComponent } from "vue";
import Journal from "./components/Journal.vue";
import Tradeoff from "./components/Tradeoff.vue";

export default defineClientConfig({
  enhance({ app }) {
    app.component("Tradeoff", Tradeoff);
    app.component("CueBoundary", defineAsyncComponent(() => import("./components/CueBoundary.vue")));
    app.component("SymbolDemo", defineAsyncComponent(() => import("./components/SymbolDemo.vue")));
    app.component("EraseRange", defineAsyncComponent(() => import("./components/EraseRange.vue")));
  },
  layouts: { Layout: Journal, BlogHome: Journal, BlogType: Journal, BlogCategory: Journal, Timeline: Journal, NotFound: Journal },
});
