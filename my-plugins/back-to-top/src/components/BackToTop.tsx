import type {
  QuartzComponent,
  QuartzComponentConstructor,
  QuartzComponentProps,
} from "@quartz-community/types"
import { classNames } from "../util/lang"
import style from "./styles/backToTop.scss"

export default (() => {
  const BackToTop: QuartzComponent = ({ displayClass }: QuartzComponentProps) => {
    return (
      <div class={classNames(displayClass, "back-to-top")}>
        <button type="button" class="back-to-top-button" aria-label="Back to top">
          ↑
        </button>
      </div>
    )
  }

  BackToTop.css = style
  BackToTop.afterDOMLoaded = `
if (!window.__backToTopHandler) {
  window.__backToTopHandler = true;
  document.addEventListener("click", (e) => {
    const target = e.target;
    if (!(target instanceof Element)) return;
    const btn = target.closest(".back-to-top-button");
    if (!btn) return;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
}
`
  return BackToTop
}) satisfies QuartzComponentConstructor
