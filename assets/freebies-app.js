(function () {
  "use strict";

  var cfg = window.FREEBIES_PAGE || {};
  var LIVE_BASE = "https://blazefoxar.github.io/bqool";
  var GITHUB_REPO = "https://github.com/Blazefoxar/bqool";
  var TRIAL = "https://account.bqool.com/freetrial?AffiliateID=167";
  var BOOKING = "https://bookings.cloud.microsoft/book/BookameetingwithChristianDelgado@bqool.com/?ismsaljsauthenabled";

  var state = {
    items: [],
    filter: "all",
    query: "",
    cache: {},
    modalItem: null,
    modalMode: "page"
  };

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove("show"); }, 1600);
  }

  function copyText(text) {
    function fallbackCopy() {
      return new Promise(function (resolve, reject) {
        var ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try {
          document.execCommand("copy");
          resolve();
        } catch (err) {
          reject(err);
        }
        ta.remove();
      });
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(fallbackCopy);
    }
    return fallbackCopy();
  }

  function githubBlob(path) {
    return GITHUB_REPO + "/blob/main/" + path.replace(/^\.\//, "");
  }

  function githubRaw(path) {
    return "https://raw.githubusercontent.com/Blazefoxar/bqool/main/" + path.replace(/^\.\//, "");
  }

  function githubDownload(path) {
    return GITHUB_REPO + "/raw/main/" + path.replace(/^\.\//, "");
  }

  function pageLiveUrl() {
    return cfg.liveUrl || (LIVE_BASE + "/" + cfg.slug + "/");
  }

  function itemDeepLink(item) {
    return pageLiveUrl() + "#" + item.id;
  }

  function itemDirectUrl(item) {
    if (item.type === "skill") return githubDownload(item.githubZipPath);
    return githubRaw(item.githubPath);
  }

  function fetchText(path) {
    if (state.cache[path]) return Promise.resolve(state.cache[path]);
    return fetch(path, { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("Could not load " + path);
      return res.text();
    }).then(function (text) {
      state.cache[path] = text;
      return text;
    });
  }

  function isFeatured(item) {
    return item.featured === true || item.tier === "pro";
  }

  function renderCallout(text) {
    var lead = "Requires Codex · Higher token usage:";
    if (String(text).indexOf(lead) === 0) {
      return '<p class="card-callout"><span class="card-callout-lead">' + lead + "</span>" + String(text).slice(lead.length) + "</p>";
    }
    return '<p class="card-callout">' + text + "</p>";
  }

  function isProItem(item) {
    return isFeatured(item) || String(item.badge || "").indexOf("Pro Prompt") === 0;
  }

  function matches(item) {
    if (state.filter === "skill" && item.type !== "skill") return false;
    if (state.filter === "prompt" && item.type !== "prompt") return false;
    if (state.filter === "pro" && !isProItem(item)) return false;
    if (!state.query) return true;
    var hay = [item.title, item.benefit, item.needs, item.badge, item.callout, item.id].join(" ").toLowerCase();
    return hay.indexOf(state.query) !== -1;
  }

  function renderCards() {
    var root = $("#cards");
    var visible = state.items.filter(matches);
    if (!visible.length) {
      root.innerHTML = '<p class="status">No freebies match that filter.</p>';
      return;
    }
    root.innerHTML = visible.map(function (item) {
      var githubPath = item.githubPath || item.path;
      var featured = isFeatured(item);
      var actions = "";
      if (item.type === "skill") {
        actions += '<a class="btn btn-primary" href="' + item.zipPath + '" download>Download Skill ZIP</a>';
        actions += '<button class="btn btn-soft" type="button" data-copy-skill="' + item.id + '">Copy SKILL.md</button>';
      } else {
        actions += '<button class="btn ' + (featured ? "btn-gold" : "btn-primary") + '" type="button" data-copy-prompt="' + item.id + '">Copy Prompt</button>';
      }
      actions += '<button class="btn btn-light" type="button" data-qr="' + item.id + '">QR Code</button>';
      actions += '<a class="btn btn-light" href="' + githubBlob(githubPath) + '" target="_blank" rel="noopener">View on GitHub</a>';
      return (
        '<article class="card' + (featured ? " card-featured" : "") + '" id="' + item.id + '" data-id="' + item.id + '">' +
          '<span class="tag' + (featured ? " tag-gold" : "") + '">' + item.badge + "</span>" +
          "<h3>" + item.title + "</h3>" +
          '<p class="benefit">' + item.benefit + "</p>" +
          '<p class="needs"><b>What you need:</b> ' + item.needs + "</p>" +
          (item.callout ? renderCallout(item.callout) : "") +
          '<div class="card-actions">' + actions + "</div>" +
          '<button class="preview-toggle" type="button" data-preview="' + item.id + '">Show live preview</button>' +
          '<div class="preview" id="preview-' + item.id + '"><pre>Loading preview...</pre></div>' +
        "</article>"
      );
    }).join("");
  }

  function openPreview(item, forceOpen) {
    var panel = $("#preview-" + item.id);
    var btn = $('[data-preview="' + item.id + '"]');
    if (!panel) return Promise.resolve();
    var willOpen = forceOpen || !panel.classList.contains("open");
    if (!willOpen) {
      panel.classList.remove("open");
      if (btn) btn.textContent = "Show live preview";
      return Promise.resolve();
    }
    panel.classList.add("open");
    if (btn) btn.textContent = "Hide live preview";
    return fetchText(item.path).then(function (text) {
      panel.querySelector("pre").textContent = text;
    }).catch(function (err) {
      panel.querySelector("pre").textContent = err.message;
    });
  }

  function highlightFromHash() {
    var id = (location.hash || "").replace(/^#/, "");
    $all(".card").forEach(function (card) { card.classList.remove("highlight"); });
    if (!id) return;
    var item = state.items.filter(function (it) { return it.id === id; })[0];
    var card = document.getElementById(id);
    if (!item || !card) return;
    if (!matches(item)) {
      state.filter = "all";
      state.query = "";
      $("#search").value = "";
      $all(".pill").forEach(function (p) { p.classList.toggle("active", p.dataset.filter === "all"); });
      renderCards();
      card = document.getElementById(id);
    }
    if (!card) return;
    card.classList.add("highlight");
    openPreview(item, true);
    card.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function drawPageQr() {
    var canvas = $("#page-qr");
    BQQR.draw(canvas, pageLiveUrl(), { scale: 8, quiet: 4, dark: "#0B1736", light: "#ffffff" });
    $("#page-qr-url").textContent = pageLiveUrl();
  }

  function openModal(item) {
    state.modalItem = item;
    state.modalMode = "page";
    $("#qr-modal").classList.add("open");
    $("#modal-title").textContent = item.title;
    updateModalQr();
  }

  function closeModal() {
    $("#qr-modal").classList.remove("open");
    state.modalItem = null;
  }

  function currentModalUrl() {
    if (!state.modalItem) return pageLiveUrl();
    return state.modalMode === "direct" ? itemDirectUrl(state.modalItem) : itemDeepLink(state.modalItem);
  }

  function updateModalQr() {
    var url = currentModalUrl();
    BQQR.draw($("#modal-qr"), url, { scale: 8, quiet: 4, dark: "#0B1736", light: "#ffffff" });
    $("#modal-url").textContent = url;
    $all("[data-modal-mode]").forEach(function (btn) {
      btn.classList.toggle("active", btn.dataset.modalMode === state.modalMode);
    });
  }

  function bindUi() {
    $("#copy-page-link").addEventListener("click", function () {
      copyText(pageLiveUrl()).then(function () { toast("Copied!"); });
    });
    $("#download-page-qr").addEventListener("click", function () {
      BQQR.downloadPng(pageLiveUrl(), cfg.slug + "-page-qr.png", { scale: 12, quiet: 4, dark: "#0B1736" });
    });
    $("#search").addEventListener("input", function (e) {
      state.query = e.target.value.trim().toLowerCase();
      renderCards();
    });
    $all(".pill").forEach(function (pill) {
      pill.addEventListener("click", function () {
        state.filter = pill.dataset.filter;
        $all(".pill").forEach(function (p) { p.classList.toggle("active", p === pill); });
        renderCards();
      });
    });
    $("#cards").addEventListener("click", function (e) {
      var previewId = e.target.getAttribute("data-preview");
      var copyPrompt = e.target.getAttribute("data-copy-prompt");
      var copySkill = e.target.getAttribute("data-copy-skill");
      var qrId = e.target.getAttribute("data-qr");
      if (previewId) {
        var item = state.items.filter(function (it) { return it.id === previewId; })[0];
        if (item) openPreview(item, false);
      }
      if (copyPrompt) {
        var promptItem = state.items.filter(function (it) { return it.id === copyPrompt; })[0];
        if (!promptItem) return;
        var btn = e.target;
        fetchText(promptItem.path).then(function (text) {
          return copyText(text);
        }).then(function () {
          btn.textContent = "Copied!";
          toast("Copied!");
          setTimeout(function () { btn.textContent = "Copy Prompt"; }, 1400);
        }).catch(function () {
          toast("Copy failed");
        });
      }
      if (copySkill) {
        var skillItem = state.items.filter(function (it) { return it.id === copySkill; })[0];
        if (!skillItem) return;
        var skillBtn = e.target;
        fetchText(skillItem.path).then(function (text) {
          return copyText(text);
        }).then(function () {
          skillBtn.textContent = "Copied!";
          toast("Copied!");
          setTimeout(function () { skillBtn.textContent = "Copy SKILL.md"; }, 1400);
        });
      }
      if (qrId) {
        var qrItem = state.items.filter(function (it) { return it.id === qrId; })[0];
        if (qrItem) openModal(qrItem);
      }
    });
    $("#modal-close").addEventListener("click", closeModal);
    $("#qr-modal").addEventListener("click", function (e) {
      if (e.target.id === "qr-modal") closeModal();
    });
    $all("[data-modal-mode]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.modalMode = btn.dataset.modalMode;
        updateModalQr();
      });
    });
    $("#download-modal-qr").addEventListener("click", function () {
      var name = (state.modalItem ? state.modalItem.id : cfg.slug) + "-qr.png";
      BQQR.downloadPng(currentModalUrl(), name, { scale: 12, quiet: 4, dark: "#0B1736" });
    });
    $("#copy-modal-link").addEventListener("click", function () {
      copyText(currentModalUrl()).then(function () { toast("Copied!"); });
    });
    window.addEventListener("hashchange", highlightFromHash);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeModal();
    });
  }

  function boot() {
    bindUi();
    drawPageQr();
    $("#trial-link-top").href = TRIAL;
    $("#book-link-top").href = BOOKING;
    $("#trial-link-cta").href = TRIAL;
    $("#book-link-cta").href = BOOKING;
    fetch("./manifest.json", { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("Could not load manifest.json");
        return res.json();
      })
      .then(function (manifest) {
        state.items = manifest.items || [];
        renderCards();
        highlightFromHash();
      })
      .catch(function (err) {
        $("#cards").innerHTML = '<p class="status">' + err.message + "</p>";
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
