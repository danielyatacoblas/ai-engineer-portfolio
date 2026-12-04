/*!
 * <bot-gateway-chat> · web component del canal web de Bot Gateway.
 * Versión de DEMO con respuestas grabadas: no hace llamadas de red ni guarda datos.
 * Responde por coincidencia de palabras clave sobre el escenario "soporte-tienda"
 * (Tostaduría Altura, negocio ficticio). El widget real habla con el gateway por
 * POST /web/messages + SSE; este archivo lo reemplaza el build de packages/channel-web.
 *
 * Uso:
 *   <script src="/demos/bot-gateway/widget/widget.js" defer></script>
 *   <bot-gateway-chat heading="Tostaduría Altura" accent="#6d4fd8"></bot-gateway-chat>
 *
 * Atributos:
 *   heading      título de la cabecera (por defecto "Asistente")
 *   accent       color de acento (cualquier color CSS válido)
 *   theme        "auto" (defecto) | "light" | "dark". "auto" sigue data-theme del <html>
 *                y, si no hay, prefers-color-scheme
 *   placeholder  texto de la caja de mensaje
 *   greeting     primer mensaje del bot
 * Tamaño: el alto se controla con la variable CSS --bgc-height (defecto 480px).
 */
(function () {
  "use strict";

  var TAG = "bot-gateway-chat";
  if (typeof window === "undefined" || !window.customElements || window.customElements.get(TAG)) return;

  // ---------- Respuestas grabadas (partes ya degradadas para el canal web) ----------
  // Canal web: hasta 4 botones, imagen sí, ubicación no (pasa a texto con coordenadas).

  var MENU = {
    type: "buttons",
    text: "¿Qué quieres hacer?",
    options: [
      { id: "ver-cafes", label: "Ver cafés" },
      { id: "tienda", label: "Ubicación y horario" },
      { id: "envios", label: "Envíos" },
      { id: "persona", label: "Hablar con una persona" },
    ],
  };

  var RESPONSES = [
    {
      id: "saludo",
      keywords: ["hola", "buenas", "buen dia", "prensa", "francesa", "cafe para", "recomienda", "molienda", "moler"],
      parts: [
        {
          type: "text",
          text: "¡Hola! Sí. Para prensa francesa te recomendamos molienda gruesa; la hacemos al momento y sin costo.",
        },
        MENU,
      ],
    },
    {
      id: "ver-cafes",
      keywords: ["cafes", "catalogo", "origen", "precios", "cuanto cuesta", "villa rica", "chanchamayo", "cajamarca", "grano", "tienen cafe", "variedad"],
      parts: [
        { type: "image", url: "https://tienda-altura.example/media/cafes-semana.jpg", mime: "image/jpeg", caption: "Cafés de la semana" },
        {
          type: "text",
          text:
            "Esta semana tenemos:\n• Villa Rica (Pasco): cacao y frutos rojos, 250 g a S/ 38\n• Chanchamayo (Junín): panela y nuez, 250 g a S/ 34\n• Cajamarca: cítrico y floral, 250 g a S/ 42\nTodos se pueden moler grueso para prensa francesa.",
        },
      ],
    },
    {
      id: "tienda",
      keywords: ["donde", "ubicacion", "direccion", "horario", "hora", "abren", "cierran", "local", "tienda", "domingo", "sabado"],
      parts: [
        { type: "text", text: "Tostaduría Altura · Calle Ficticia 123, Lima (-12.1211, -77.0297)" },
        { type: "text", text: "Abrimos de lunes a sábado de 8:00 a 20:00 y los domingos de 9:00 a 14:00." },
      ],
    },
    {
      id: "envios",
      keywords: ["envio", "envian", "enviar", "delivery", "despacho", "provincia", "courier", "llega", "reparto", "domicilio"],
      parts: [
        {
          type: "text",
          text: "Enviamos en Lima en 24 h (S/ 10, gratis desde S/ 120) y a provincias en 48 a 72 h por courier. Si quieres hacer un pedido grande o con factura, te paso con el equipo.",
        },
      ],
    },
    {
      id: "persona",
      handoff: true,
      keywords: ["persona", "humano", "asesor", "ventas", "factura", "hablar con", "atencion al cliente"],
      parts: [{ type: "text", text: "Te paso con una persona del equipo. Te responderá por este mismo chat." }],
    },
  ];

  var DEFAULT_REPLY = {
    id: "default",
    parts: [
      {
        type: "text",
        text: "No tengo una respuesta grabada para eso. En esta demo puedo contarte de los cafés, la tienda, los envíos o pasarte con una persona.",
      },
      MENU,
    ],
  };

  var HUMAN_REPLY =
    "Hola, soy Carla, de ventas (en esta demo el mensaje está grabado). Para 5 kg te damos 10 % de descuento y emitimos factura. ¿A qué distrito lo enviamos?";

  var HUMAN_MODE_REPLY =
    "La conversación está en modo humano: en el sistema real el bot deja de responder y tu mensaje llega a la bandeja del panel. En esta demo no hay nadie al otro lado.";

  // ---------- Utilidades ----------

  function normalize(s) {
    return String(s)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9ñ\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  /** Respuesta con más palabras clave presentes; empate: la primera. Sin coincidencias: DEFAULT_REPLY. */
  function matchReply(text) {
    var t = " " + normalize(text) + " ";
    var best = null;
    var bestScore = 0;
    for (var i = 0; i < RESPONSES.length; i++) {
      var r = RESPONSES[i];
      var score = 0;
      // Coincidencia al inicio de palabra: "hora" no cuenta dentro de "ahora".
      for (var k = 0; k < r.keywords.length; k++) if (t.indexOf(" " + r.keywords[k]) !== -1) score++;
      if (score > bestScore) {
        best = r;
        bestScore = score;
      }
    }
    return best || DEFAULT_REPLY;
  }

  function byId(id) {
    for (var i = 0; i < RESPONSES.length; i++) if (RESPONSES[i].id === id) return RESPONSES[i];
    return DEFAULT_REPLY;
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function isColor(v) {
    return !!v && typeof CSS !== "undefined" && CSS.supports && CSS.supports("color", v);
  }

  var STYLE =
    ":host{display:block;height:var(--bgc-height,480px);min-height:320px;font:14px/1.45 ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif;" +
    "--bg:#12151b;--surface:#181c24;--surface-2:#1f2430;--border:#2b3240;--fg:#e8eaef;--muted:#a1a9b8;--acc:var(--bgc-accent,#b39dfb);color-scheme:dark}" +
    ":host([data-scheme=light]){--bg:#ffffff;--surface:#f6f5f2;--surface-2:#efede8;--border:#dedbd4;--fg:#16181d;--muted:#4f5664;--acc:var(--bgc-accent,#6d4fd8);color-scheme:light}" +
    "*{box-sizing:border-box}" +
    ".box{display:flex;flex-direction:column;height:100%;background:var(--bg);color:var(--fg);border:1px solid var(--border);border-radius:14px;overflow:hidden}" +
    "header{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--border);background:var(--surface)}" +
    ".av{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;font-weight:600;font-size:13px;color:var(--acc);background:color-mix(in oklab,var(--acc) 16%,transparent);border:1px solid color-mix(in oklab,var(--acc) 45%,transparent);flex:none}" +
    ".ttl{display:flex;flex-direction:column;min-width:0;flex:1}" +
    ".ttl strong{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".tag{font:11px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted)}" +
    ".rst{flex:none;background:none;border:1px solid var(--border);color:var(--muted);border-radius:8px;padding:4px 8px;font:inherit;font-size:12px;cursor:pointer}" +
    ".rst:hover{color:var(--fg)}" +
    ".log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;overscroll-behavior:contain}" +
    ".row{display:flex;flex-direction:column;max-width:85%;gap:6px}" +
    ".row.me{align-self:flex-end;align-items:flex-end}" +
    ".row.bot{align-self:flex-start}" +
    ".b{padding:8px 11px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}" +
    ".me .b{background:color-mix(in oklab,var(--acc) 22%,var(--surface));border:1px solid color-mix(in oklab,var(--acc) 40%,transparent);border-bottom-right-radius:4px}" +
    ".bot .b{background:var(--surface);border:1px solid var(--border);border-bottom-left-radius:4px}" +
    ".who{font-size:11px;color:var(--muted)}" +
    ".sys{align-self:center;max-width:92%;text-align:center;font-size:12px;color:var(--muted);border:1px dashed var(--border);border-radius:10px;padding:6px 10px}" +
    ".chips{display:flex;flex-wrap:wrap;gap:6px}" +
    ".chip{font:inherit;font-size:13px;padding:5px 10px;border-radius:999px;border:1px solid color-mix(in oklab,var(--acc) 55%,transparent);background:transparent;color:var(--acc);cursor:pointer}" +
    ".chip:hover:not(:disabled){background:color-mix(in oklab,var(--acc) 14%,transparent)}" +
    ".chip:disabled{opacity:.45;cursor:default}" +
    ".img{width:220px;max-width:100%;border-radius:12px;overflow:hidden;border:1px solid var(--border);background:var(--surface)}" +
    ".ph{height:110px;display:grid;place-items:center;color:var(--muted);background:repeating-linear-gradient(135deg,var(--surface-2) 0 10px,var(--surface) 10px 20px)}" +
    ".img figcaption{padding:6px 10px;font-size:12px;color:var(--muted)}" +
    ".typing{align-self:flex-start;display:flex;align-items:center;gap:8px;font-size:12px;color:var(--muted)}" +
    ".dots{display:inline-flex;gap:3px}.dots i{width:5px;height:5px;border-radius:50%;background:currentColor;opacity:.4;animation:bgc 1s infinite}" +
    ".dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}" +
    "@keyframes bgc{50%{opacity:1;transform:translateY(-2px)}}" +
    "@media (prefers-reduced-motion:reduce){.dots i{animation:none}}" +
    "form{display:flex;gap:8px;padding:10px;border-top:1px solid var(--border);background:var(--surface)}" +
    "input{flex:1;min-width:0;font:inherit;padding:8px 10px;border-radius:10px;border:1px solid var(--border);background:var(--bg);color:var(--fg)}" +
    "input::placeholder{color:var(--muted)}" +
    ".send{font:inherit;font-weight:600;padding:8px 12px;border-radius:10px;border:1px solid color-mix(in oklab,var(--acc) 60%,transparent);background:color-mix(in oklab,var(--acc) 18%,transparent);color:var(--fg);cursor:pointer}" +
    ".send:disabled{opacity:.5;cursor:default}" +
    ".note{padding:0 10px 8px;font-size:11px;color:var(--muted);background:var(--surface)}" +
    ":focus-visible{outline:2px solid var(--acc);outline-offset:2px}" +
    ".sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}";

  var IMG_ICON =
    '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>';

  class BotGatewayChat extends HTMLElement {
    static get observedAttributes() {
      return ["heading", "accent", "theme", "placeholder"];
    }
  }

  var proto = BotGatewayChat.prototype;

  proto.connectedCallback = function () {
    if (!this._root) this._build();
    this._timers = this._timers || [];
    var self = this;
    this._onTheme = function () {
      self._applyTheme();
    };
    this._mql = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;
    if (this._mql && this._mql.addEventListener) this._mql.addEventListener("change", this._onTheme);
    window.addEventListener("themechange", this._onTheme);
    if (window.MutationObserver) {
      this._mo = new MutationObserver(this._onTheme);
      this._mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    }
    this._applyTheme();
    this._applyAttrs();
    if (!this._started) this._reset();
  };

  proto.disconnectedCallback = function () {
    this._clearTimers();
    if (this._mql && this._mql.removeEventListener) this._mql.removeEventListener("change", this._onTheme);
    window.removeEventListener("themechange", this._onTheme);
    if (this._mo) this._mo.disconnect();
    // Al volver a montarse, la conversación arranca de cero.
    this._started = false;
  };

  proto.attributeChangedCallback = function () {
    if (!this._root) return;
    this._applyAttrs();
    this._applyTheme();
  };

  proto._build = function () {
    var root = this.attachShadow({ mode: "open" });
    this._root = root;
    var style = el("style");
    style.textContent = STYLE;
    var box = el("div", "box");

    var header = el("header");
    this._av = el("div", "av");
    this._av.setAttribute("aria-hidden", "true");
    var ttl = el("div", "ttl");
    this._title = el("strong");
    var tag = el("span", "tag", "demo con respuestas grabadas");
    ttl.appendChild(this._title);
    ttl.appendChild(tag);
    var rst = el("button", "rst", "Reiniciar");
    rst.type = "button";
    rst.setAttribute("aria-label", "Reiniciar la conversación");
    var self = this;
    rst.addEventListener("click", function () {
      self._reset();
      self._input.focus();
    });
    header.appendChild(this._av);
    header.appendChild(ttl);
    header.appendChild(rst);

    this._log = el("div", "log");
    this._log.setAttribute("role", "log");
    this._log.setAttribute("aria-live", "polite");
    this._log.setAttribute("aria-label", "Mensajes del chat");
    this._log.tabIndex = 0;

    var form = el("form");
    var label = el("label", "sr", "Escribe tu mensaje");
    var id = "bgc-in-" + Math.random().toString(36).slice(2, 8);
    label.htmlFor = id;
    this._input = el("input");
    this._input.id = id;
    this._input.type = "text";
    this._input.autocomplete = "off";
    this._input.maxLength = 500;
    this._send = el("button", "send", "Enviar");
    this._send.type = "submit";
    form.appendChild(label);
    form.appendChild(this._input);
    form.appendChild(this._send);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = self._input.value.trim();
      if (!v || self._busy) return;
      self._input.value = "";
      self._userSays(v, null);
    });

    var note = el("div", "note", "Simulado: no se envía nada a ningún servidor. No escribas datos personales.");

    box.appendChild(header);
    box.appendChild(this._log);
    box.appendChild(form);
    box.appendChild(note);
    root.appendChild(style);
    root.appendChild(box);
  };

  proto._applyAttrs = function () {
    var heading = this.getAttribute("heading") || "Asistente";
    this._title.textContent = heading;
    this._av.textContent = heading.trim().charAt(0).toUpperCase() || "A";
    this._input.placeholder = this.getAttribute("placeholder") || "Pregunta por cafés, horario o envíos…";
    var acc = this.getAttribute("accent");
    if (isColor(acc)) this.style.setProperty("--bgc-accent", acc);
    else this.style.removeProperty("--bgc-accent");
  };

  proto._applyTheme = function () {
    var t = (this.getAttribute("theme") || "auto").toLowerCase();
    var scheme;
    if (t === "light" || t === "dark") scheme = t;
    else {
      var doc = document.documentElement.getAttribute("data-theme");
      if (doc === "light" || doc === "dark") scheme = doc;
      else scheme = this._mql && this._mql.matches ? "light" : "dark";
    }
    if (this.getAttribute("data-scheme") !== scheme) this.setAttribute("data-scheme", scheme);
  };

  proto._clearTimers = function () {
    (this._timers || []).forEach(clearTimeout);
    this._timers = [];
    this._hideTyping();
  };

  proto._later = function (fn, ms) {
    var self = this;
    var t = setTimeout(function () {
      self._timers = self._timers.filter(function (x) {
        return x !== t;
      });
      fn();
    }, ms);
    this._timers.push(t);
  };

  proto._reset = function () {
    this._clearTimers();
    this._started = true;
    this._mode = "bot";
    this._setBusy(false);
    this._log.textContent = "";
    var greeting =
      this.getAttribute("greeting") ||
      "Hola, soy el asistente de " + (this.getAttribute("heading") || "la tienda") + ". Escribe tu pregunta o elige una opción.";
    this._botSays([{ type: "text", text: greeting }, MENU], "bot");
  };

  proto._setBusy = function (b) {
    this._busy = b;
    this._send.disabled = b;
  };

  proto._scroll = function () {
    this._log.scrollTop = this._log.scrollHeight;
  };

  proto._userSays = function (text, buttonId) {
    var row = el("div", "row me");
    row.appendChild(el("div", "b", text));
    this._log.appendChild(row);
    this._scroll();

    if (this._mode === "human") {
      this._typing("bot", 700, function () {
        this._system(HUMAN_MODE_REPLY);
      });
      return;
    }
    var reply = buttonId ? byId(buttonId) : matchReply(text);
    var len = reply.parts.reduce(function (n, p) {
      return n + (p.text ? p.text.length : 40);
    }, 0);
    this._typing("bot", 500 + Math.min(1200, len * 6), function () {
      if (reply.handoff) {
        this._system(reply.parts[0].text);
        this._mode = "human";
        this._typing("Carla (ventas)", 2200, function () {
          this._botSays([{ type: "text", text: HUMAN_REPLY }], "Carla (ventas) · persona");
        });
      } else {
        this._botSays(reply.parts, "bot");
      }
    });
  };

  proto._typing = function (who, ms, then) {
    var self = this;
    this._setBusy(true);
    this._hideTyping();
    var t = el("div", "typing");
    var dots = el("span", "dots");
    dots.setAttribute("aria-hidden", "true");
    dots.innerHTML = "<i></i><i></i><i></i>";
    t.appendChild(dots);
    t.appendChild(el("span", "", (who === "bot" ? "" : who + " ") + "escribiendo…"));
    this._typingEl = t;
    this._log.appendChild(t);
    this._scroll();
    this._later(function () {
      self._hideTyping();
      self._setBusy(false);
      then.call(self);
    }, ms);
  };

  proto._hideTyping = function () {
    if (this._typingEl && this._typingEl.parentNode) this._typingEl.parentNode.removeChild(this._typingEl);
    this._typingEl = null;
  };

  proto._system = function (text) {
    var n = el("div", "sys", text);
    n.setAttribute("role", "status");
    this._log.appendChild(n);
    this._scroll();
  };

  proto._botSays = function (parts, who) {
    var self = this;
    var row = el("div", "row bot");
    if (who !== "bot") row.appendChild(el("span", "who", who));
    parts.forEach(function (p) {
      if (p.type === "text") row.appendChild(el("div", "b", p.text));
      else if (p.type === "image") {
        var fig = el("figure", "img");
        fig.style.margin = "0";
        var ph = el("div", "ph");
        ph.innerHTML = IMG_ICON;
        fig.appendChild(ph);
        fig.appendChild(el("figcaption", "", (p.caption || "Imagen") + " · imagen simulada"));
        row.appendChild(fig);
      } else if (p.type === "buttons") {
        if (p.text) row.appendChild(el("div", "b", p.text));
        var group = el("div", "chips");
        group.setAttribute("role", "group");
        group.setAttribute("aria-label", p.text || "Opciones");
        p.options.forEach(function (o) {
          var btn = el("button", "chip", o.label);
          btn.type = "button";
          btn.addEventListener("click", function () {
            if (self._busy) return;
            Array.prototype.forEach.call(group.querySelectorAll("button"), function (b) {
              b.disabled = true;
            });
            self._userSays(o.label, o.id);
          });
          group.appendChild(btn);
        });
        row.appendChild(group);
      }
    });
    this._log.appendChild(row);
    this._scroll();
  };

  window.customElements.define(TAG, BotGatewayChat);
})();
