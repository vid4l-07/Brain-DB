// src/util/lang.ts
function classNames(...classes) {
  return classes.filter(Boolean).join(" ");
}

// src/components/styles/backToTop.scss
var backToTop_default = ".back-to-top {\n  display: flex;\n  justify-content: center;\n  align-items: center;\n  margin: 2rem 0 1rem;\n}\n\n.back-to-top-button {\n  background: transparent;\n  color: var(--secondary);\n  border: none;\n  border-radius: 999px;\n  padding: 0.5rem 1rem;\n  font-family: var(--bodyFont);\n  font-size: 0.95rem;\n  cursor: pointer;\n  transition: color 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;\n}\n\n.back-to-top-button:hover,\n.back-to-top-button:focus-visible {\n  color: var(--tertiary);\n  border-color: var(--tertiary);\n  background-color: var(--highlight);\n  outline: none;\n}";
var l;
l = { __e: function(n2, l2, u3, t2) {
  for (var i2, r2, o2; l2 = l2.__; ) if ((i2 = l2.__c) && !i2.__) try {
    if ((r2 = i2.constructor) && null != r2.getDerivedStateFromError && (i2.setState(r2.getDerivedStateFromError(n2)), o2 = i2.__d), null != i2.componentDidCatch && (i2.componentDidCatch(n2, t2 || {}), o2 = i2.__d), o2) return i2.__E = i2;
  } catch (l3) {
    n2 = l3;
  }
  throw n2;
} }, "function" == typeof Promise ? Promise.prototype.then.bind(Promise.resolve()) : setTimeout, Math.random().toString(8);

// node_modules/preact/jsx-runtime/dist/jsxRuntime.mjs
var f2 = 0;
function u2(e2, t2, n2, o2, i2, u3) {
  t2 || (t2 = {});
  var a2, c2, p2 = t2;
  if ("ref" in p2) for (c2 in p2 = {}, t2) "ref" == c2 ? a2 = t2[c2] : p2[c2] = t2[c2];
  var l2 = { type: e2, props: p2, key: n2, ref: a2, __k: null, __: null, __b: 0, __e: null, __c: null, constructor: void 0, __v: --f2, __i: -1, __u: 0, __source: i2, __self: u3 };
  if ("function" == typeof e2 && (a2 = e2.defaultProps)) for (c2 in a2) void 0 === p2[c2] && (p2[c2] = a2[c2]);
  return l.vnode && l.vnode(l2), l2;
}

// src/components/BackToTop.tsx
var BackToTop_default = (() => {
  const BackToTop = ({ displayClass }) => {
    return /* @__PURE__ */ u2("div", { class: classNames(displayClass, "back-to-top"), children: /* @__PURE__ */ u2("button", { type: "button", class: "back-to-top-button", "aria-label": "Back to top", children: "\u2191" }) });
  };
  BackToTop.css = backToTop_default;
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
`;
  return BackToTop;
});

export { BackToTop_default as BackToTop };
//# sourceMappingURL=index.js.map
//# sourceMappingURL=index.js.map