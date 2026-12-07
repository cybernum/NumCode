/* NumCode app: Supabase login, quizzes, points, teacher tools. */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  const cfg = window.NUMCODE || {};
  const root = $("#auth-box") || $("#quiz-app") || $("#teacher-app");
  if (!root) return;
  if (!window.supabase || !cfg.url || !cfg.key) { root.textContent = "Setup problem: check config.js and your internet connection."; return; }
  const sb = window.supabase.createClient(cfg.url, cfg.key);
  let me = null;
  const say = (box, t, bad) => { box.textContent = t; box.className = "msg" + (bad ? " bad" : ""); };
  const field = (label, type, id) => { const w = el("div", "fld"); const l = el("label", "", label); l.htmlFor = id; const i = el("input", "field"); i.id = id; i.type = type; w.append(l, i); return [w, i]; };
  async function load() {
    me = null;
    try { /* if Supabase cannot be reached (or is too slow), carry on as logged out so pages still show */
      await Promise.race([(async () => {
        const { data: { session } } = await sb.auth.getSession();
        if (session) { const { data } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle(); me = data; }
      })(), new Promise((r) => setTimeout(r, 6000))]);
    } catch (e) { me = null; }
    document.querySelectorAll('.nav-links a[href="account.html"]').forEach((a) => { a.textContent = me ? me.name.split(" ")[0] : "Log in"; });
  }

  /* ---------- Account ---------- */
  async function account() {
    const box = $("#auth-box"); box.textContent = "Checking your login…"; await load(); box.replaceChildren();
    const note = el("p", "msg"); note.setAttribute("aria-live", "polite");
    if (!me) {
      const [n, name] = field("Name (for new accounts)", "text", "nm"), [e, email] = field("Email", "email", "em"), [p, pw] = field("Password (6+ characters)", "password", "pw");
      const rw = el("div", "fld"), rl = el("label", "", "I am a"), role = el("select", "field"); rl.htmlFor = "rl"; role.id = "rl";
      [["student", "Student"], ["teacher", "Teacher"]].forEach(([v, t]) => { const o = el("option", "", t); o.value = v; role.appendChild(o); }); rw.append(rl, role);
      const row = el("div", "cta-row"), li = el("button", "btn", "Log in"), su = el("button", "btn btn-ghost", "Create account");
      li.onclick = async () => { const { error } = await sb.auth.signInWithPassword({ email: email.value, password: pw.value }); error ? say(note, error.message, 1) : account(); };
      su.onclick = async () => {
        if (!name.value.trim()) return say(note, "Enter your name first.", 1);
        const { data, error } = await sb.auth.signUp({ email: email.value, password: pw.value, options: { data: { name: name.value.trim(), role: role.value } } });
        if (error) return say(note, error.message, 1);
        data.session ? account() : say(note, "Account created. Check your email to confirm it, then log in.");
      };
      row.append(li, su); box.append(n, e, p, rw, row, note); return;
    }
    box.append(el("h2", "", "Hi, " + me.name), el("p", "", (me.role === "teacher" ? "Teacher account" : "Student account") + " · " + me.points + " points"));
    { const a = el("a", "btn", "Make a quiz and see results"); a.href = "teacher.html"; box.append(a); }
    const out = el("button", "btn btn-ghost sm", "Log out"); out.onclick = async () => { await sb.auth.signOut(); account(); };
    box.append(note, out, el("h3", "", "Learning history"));
    const { data: rs } = await sb.from("results").select("*").eq("student_id", me.id).order("created_at", { ascending: false }).limit(20);
    box.append(table(["Quiz", "Score", "Date"], (rs || []).map((r) => [r.quiz_title, r.score + " / " + r.total, new Date(r.created_at).toLocaleDateString()]), "No quizzes yet. Take one on the Quizzes page."));
  }
  function table(head, rows, empty) {
    if (!rows.length) return el("p", "", empty);
    const w = el("div", "table-wrap"), t = el("table"), tr = el("tr");
    head.forEach((h) => tr.appendChild(el("th", "", h)));
    t.appendChild(el("thead")).appendChild(tr); const tb = t.appendChild(el("tbody"));
    rows.forEach((r) => { const x = el("tr"); r.forEach((c) => x.appendChild(el("td", "", c))); tb.appendChild(x); });
    w.appendChild(t); return w;
  }

  /* ---------- Quizzes ---------- */
  /* Multiple choice: [question, options, correctIndex, why, tip].  Typed code: { code: 1, q, hint, ok: [regex], ans, why, tip }.
     Typed answers are checked after whitespace is tidied, so spacing and line breaks do not matter. */
  const P = {
    html: ["HTML practice", "lessons.html#html", [
      ["Which tag creates the largest heading?", ["<h6>", "<h1>", "<head>", "<header>"], 1, "Headings run from <h1> (largest) down to <h6> (smallest). <head> and <header> are different things, not headings.", "Smaller number = bigger heading. Use <h1> once per page for the main title."],
      ["Which tag makes a link?", ["<link>", "<a>", "<href>", "<url>"], 1, "The <a> (anchor) tag makes a clickable link, and its href attribute holds the address. <link> is only used in the <head> to attach files like stylesheets.", "Remember the pattern: <a href=\"address\">text</a>. Think “a” for anchor."],
      ["Which attribute gives an image its alternative text?", ["src", "alt", "title", "href"], 1, "alt is read by screen readers and shown if the image cannot load. src is the image file, and href belongs to links.", "Always add alt text to images. Describe what the picture shows in a few words."],
      ["Which tag starts a bullet list?", ["<ol>", "<li>", "<ul>", "<list>"], 2, "<ul> is an unordered (bullet) list. <ol> is numbered, and <li> is a single item inside either list.", "ul = bullets, ol = numbers, li = each item. Items always go inside a list tag."],
      ["Which tag wraps form inputs?", ["<input>", "<form>", "<label>", "<fieldset>"], 1, "<form> wraps the fields so they are sent together. <input> is one field, and <label> names a field.", "Build forms from the outside in: <form>, then <label> and <input> inside it."],
      { code: 1, q: "Type the HTML for a link to https://example.com that shows the text Home.", hint: "Use the <a> tag with an href attribute, then the text, then close the tag.", ok: [/^<a href="https:\/\/example\.com\/?">Home<\/a>$/i], ans: "<a href=\"https://example.com\">Home</a>", why: "A link needs an opening <a> tag with the address in href, the visible text, and a closing </a>.", tip: "Pattern: <a href=\"ADDRESS\">TEXT</a>. Put the address in quotes and do not forget </a>." },
      { code: 1, q: "Type an image tag that shows photo.jpg with the alt text Cat.", hint: "<img> has no closing tag. It needs src for the file and alt for the description.", ok: [/^<img (src="photo\.jpg" alt="Cat"|alt="Cat" src="photo\.jpg")\/?>$/i], ans: "<img src=\"photo.jpg\" alt=\"Cat\">", why: "<img> is a self-contained tag. src points to the file and alt describes it for people who cannot see it.", tip: "Pattern: <img src=\"FILE\" alt=\"DESCRIPTION\">. Attributes go inside the tag, separated by spaces." },
      { code: 1, q: "Type a bullet list that has one item: Apple.", hint: "A <ul> wraps one or more <li> items.", ok: [/^<ul><li>Apple<\/li><\/ul>$/i], ans: "<ul>\n  <li>Apple</li>\n</ul>", why: "The <ul> tag makes the bullet list, and each item sits inside its own <li>...</li>.", tip: "Close the inside first (</li>) and then the outside (</ul>). Tags close in reverse order." }
    ]],
    css: ["CSS practice", "lessons.html#css", [
      ["Which property changes text color?", ["font-style", "text-color", "color", "background"], 2, "color sets the text color. background sets the background, and font-style is for italic or normal. text-color does not exist in CSS.", "Property names must be exact. If one does not work, check the spelling and look it up."],
      ["Which selector targets class “card”?", ["#card", ".card", "card", "*card"], 1, "A dot targets a class, so .card matches class=\"card\". A hash (#) targets an id, and plain card would target a <card> tag.", "Dot = class, hash = id. Say it out loud until it sticks."],
      ["Which property adds space inside an element's border?", ["margin", "padding", "gap", "spacing"], 1, "padding is the space between the content and the border (inside). margin is the space outside the border.", "Padding = inside, margin = outside. Picture a gift box: padding is the cushioning inside."],
      ["Which declaration makes a flex container?", ["display: flex", "flex: on", "position: flex", "float: flex"], 0, "display: flex turns an element into a flex container, so its children line up and can be aligned easily.", "Set display: flex on the parent, not on the children you want to arrange."],
      ["Which unit is relative to the parent font size?", ["px", "em", "cm", "pt"], 1, "em is relative to the font size of the parent. px is a fixed pixel size, and cm and pt are fixed physical units.", "Use em or rem for text that should scale with the user's settings."],
      { code: 1, q: "Type a CSS rule that makes every p element red.", hint: "Selector, then curly braces, then color: red; inside.", ok: [/^p\{color:(red|#f00|#ff0000|rgb\(255,0,0\));?\}$/i], ans: "p {\n  color: red;\n}", why: "A rule has a selector (p), then a block in { } holding property: value; pairs.", tip: "Pattern: selector { property: value; }. Use a colon between property and value and end with a semicolon." },
      { code: 1, q: "Type a CSS rule that gives the class box padding of 10px.", hint: "Remember the dot for classes: .box", ok: [/^\.box\{padding:10px;?\}$/i], ans: ".box {\n  padding: 10px;\n}", why: "A class selector starts with a dot. Inside the braces, padding: 10px; adds 10 pixels of space inside the border.", tip: "Do not forget the dot before the class name. Without it, CSS looks for a <box> tag." },
      { code: 1, q: "Type a rule for the class row that makes it a flex container and centers its items horizontally.", hint: "You need two declarations: display and justify-content.", ok: [/^\.row\{(display:flex;justify-content:center|justify-content:center;display:flex);?\}$/i], ans: ".row {\n  display: flex;\n  justify-content: center;\n}", why: "display: flex makes the container, and justify-content: center centers the items along the main axis (horizontally by default).", tip: "Flex needs display: flex first. Alignment properties like justify-content only work after that." }
    ]],
    java: ["Java practice", "lessons.html#java", [
      ["Which statement prints a line?", ["System.out.println()", "console.log()", "print.line()", "echo()"], 0, "System.out.println() prints text and moves to a new line in Java. console.log() is JavaScript, and the others are not Java.", "Capital S in System, and everything else lowercase. Java is case-sensitive."],
      ["Which type stores whole numbers?", ["String", "double", "int", "boolean"], 2, "int stores whole numbers. double stores decimals, String stores text, and boolean stores true or false.", "Match the type to the data: int = 5, double = 5.5, String = \"five\", boolean = true."],
      ["Which keyword repeats code a set number of times?", ["if", "for", "else", "switch"], 1, "A for loop repeats code a known number of times. if, else and switch make decisions instead of repeating.", "Use for when you know how many times, and while when you repeat until something changes."],
      ["What does void mean in a method?", ["Returns text", "Returns nothing", "Returns a number", "Runs forever"], 1, "void means the method does its job but gives no value back. To return something, replace void with the type, such as int or String.", "Look at the word before the method name. That is what the method hands back."],
      ["Which operator checks equality?", ["=", "==", "=>", "!="], 1, "== compares two values. A single = stores a value in a variable, and != checks that they are different. => is not a Java operator.", "One = stores, two == compares. Mixing them up is a very common bug."],
      { code: 1, q: "Type the Java statement that prints Hello.", hint: "Start with System.out.println, put \"Hello\" in parentheses, and end with a semicolon.", ok: [/^System\.out\.println\("Hello"\);$/], ans: "System.out.println(\"Hello\");", why: "println is called on System.out. The text goes in double quotes inside the parentheses, and the statement ends with ;", tip: "Check capital letters, double quotes around text, and the semicolon at the end." },
      { code: 1, q: "Type the Java statement that declares an int variable named age with the value 16.", hint: "Pattern: type name = value;", ok: [/^int age=16;$/], ans: "int age = 16;", why: "A declaration lists the type (int), the name (age), an equals sign, the value, and a semicolon.", tip: "Pattern: TYPE NAME = VALUE; Whole numbers are written without quotes." },
      { code: 1, q: "Type only the for loop header (no body) that counts i from 1 to 5.", hint: "for (start; condition; step). Start at int i = 1, keep going while i <= 5, and add 1 with i++.", ok: [/^for\(int i=1;i(<=5|<6);i(\+\+|\+=1)\)\{?\}?$/], ans: "for (int i = 1; i <= 5; i++) {", why: "The header has three parts separated by semicolons: where to start, when to keep going, and how to step.", tip: "Read it as: start at 1; continue while i is 5 or less; add 1 each time. Use <= to include 5." }
    ]]
  };
  /* Tidy typed code so spacing and line breaks do not matter. */
  const tidy = (s, lang) => {
    s = s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
    if (lang !== "java") s = s.replace(/'/g, '"');
    return s.replace(/ ?([<>{}();:=,\/]) ?/g, "$1");
  };
  /* Explain what is probably wrong with a typed answer. */
  function diagnose(raw, lang, cur) {
    const t = [], n = (re) => (raw.match(re) || []).length;
    if (!raw.trim()) return ["The box was empty. Try typing your best attempt. Wrong answers teach more than blank ones."];
    if (n(/"/g) % 2) t.push("Quotes must come in pairs. Every opening \" needs a closing \".");
    if (n(/\(/g) !== n(/\)/g)) t.push("Count your parentheses: every ( needs a matching ).");
    if (n(/\{/g) !== n(/\}/g) && !(lang === "java" && /^for/.test(cur.ans))) t.push("Count your curly braces: every { needs a matching }.");
    if (lang === "html") {
      if (n(/</g) !== n(/>/g)) t.push("Every tag starts with < and ends with >. One of yours is missing a bracket.");
      ["a", "ul", "ol", "li", "p", "h1", "h2", "button", "form"].forEach((g) => { if (new RegExp("<" + g + "[\\s>]", "i").test(raw) && !new RegExp("</" + g + ">", "i").test(raw)) t.push("You opened <" + g + "> but never closed it with </" + g + ">."); });
    }
    if (lang === "css") {
      if (/=/.test(raw)) t.push("CSS uses a colon (:) between a property and its value, not an equals sign.");
      else if (/:/.test(raw) && !/;/.test(raw)) t.push("End each CSS declaration with a semicolon (;).");
    }
    if (lang === "java") {
      if (/'/.test(raw)) t.push("Java text uses double quotes (\"like this\"), not single quotes.");
      if (/;\s*$/.test(cur.ans) && !/;\s*$/.test(raw)) t.push("Java statements end with a semicolon (;).");
      if (cur.ok.some((re) => !re.test(tidy(raw, lang)) && new RegExp(re.source, "i").test(tidy(raw, lang)))) t.push("Check your capital letters. Java is case-sensitive, so System and system are different.");
    }
    return t;
  }
  let screen = 0;
  async function quizHome() {
    const mine = ++screen;
    const draw = () => {
    const box = $("#quiz-app"); box.replaceChildren();
    box.append(el("p", "", me ? "Signed in as " + me.name + ". Results and points are saved." : "You are not logged in. You can practice, but results are only saved when you log in."));
    const g = el("div", "grid g3");
    Object.keys(P).forEach((k) => { const qs = P[k][2], nc = qs.filter((x) => !Array.isArray(x)).length, c = el("article", "card"), b = el("button", "btn", "Start"); c.append(el("h3", "", P[k][0]), el("p", "", qs.length + " questions (" + nc + " type-the-code) · 1 point each"), b); b.onclick = () => run({ code: "practice-" + k, title: P[k][0], lang: k, lesson: P[k][1], questions: qs.map((x) => Array.isArray(x) ? { q: x[0], o: x[1], a: x[2], why: x[3], tip: x[4] } : x) }); g.appendChild(c); });
    box.appendChild(g);
    const [f, code] = field("Teacher's quiz code", "text", "qc"), b = el("button", "btn btn-ghost", "Join quiz"), note = el("p", "msg"); note.setAttribute("aria-live", "polite");
    b.onclick = async () => { if (!me) return say(note, "Log in first to join a teacher's quiz.", 1); const { data } = await sb.rpc("get_quiz", { p_code: code.value.trim() }); data && data[0] ? run(data[0]) : say(note, "No quiz found with that code.", 1); };
    const mk = el("a", "btn btn-ghost", "Make your own quiz"); mk.href = "teacher.html";
    box.append(el("h3", "", "Have a quiz code?"), f, b, note, el("h3", "", "Want to write questions?"), mk);
    };
    draw(); /* show the quizzes straight away, then update once the login check finishes */
    await load();
    if (mine === screen) draw();
  }
  function run(qz, retry) {
    screen++;
    const box = $("#quiz-app"); let i = 0, score = 0; const log = [], lang = qz.lang || "";
    const step = () => {
      box.replaceChildren();
      if (i >= qz.questions.length) return finish();
      const cur = qz.questions[i], fb = el("div", "feedback"); fb.setAttribute("aria-live", "polite");
      box.append(el("p", "kicker", qz.title + (retry ? " (practice round)" : "") + " · Question " + (i + 1) + " of " + qz.questions.length + (cur.code ? " · Type the code" : "")), el("h3", "", cur.q));
      /* Learning feedback: True/False, why, and how to get better. */
      const report = (right, mine, extra) => {
        score += right ? 1 : 0;
        const answer = cur.code ? cur.ans : cur.o[cur.a];
        log.push({ q: cur.q, right, mine, answer, tip: cur.tip, code: !!cur.code });
        fb.className = "feedback show " + (right ? "ok" : "bad"); fb.replaceChildren();
        fb.append(el("p", "verdict", right ? "True ✔ That is correct!" : "False ✘ Not quite."));
        if (!right) { fb.append(el("p", "", cur.code ? "One correct answer:" : "You chose: " + mine + ". The correct answer is: " + answer)); if (cur.code) fb.append(el("pre", "sample", answer)); }
        (extra || []).forEach((x) => fb.append(el("p", "", "• " + x)));
        fb.append(el("p", "", "Why: " + (cur.why || (right ? "Well done." : "Compare your answer with the correct one above, then review the lesson to see how it works."))));
        fb.append(el("p", "tipline", "How to get better: " + (cur.tip || "Open the matching lesson on the Lessons page and try the example yourself.")));
        const nx = el("button", "btn", i + 1 >= qz.questions.length ? "See results" : "Next question"); nx.onclick = () => { i++; step(); }; fb.append(nx); nx.focus({ preventScroll: true });
        fb.scrollIntoView({ block: "nearest", behavior: "smooth" });
      };
      if (cur.code) {
        const ta = el("textarea", "field code-in"), go = el("button", "btn", "Check my code"), hb = el("button", "btn btn-ghost sm", "Need a hint?"), hint = el("p", "msg");
        ta.rows = 4; ta.spellcheck = false; ta.autocomplete = "off"; ta.setAttribute("aria-label", "Type your code here"); ta.placeholder = "Type your code here. Spacing and line breaks are flexible.";
        hint.setAttribute("aria-live", "polite"); hb.onclick = () => { hint.textContent = "Hint: " + cur.hint; hb.disabled = true; };
        const check = () => {
          if (!ta.value.trim()) return say(hint, "Type something first. A wrong try still helps you learn.", 1);
          const ok = cur.ok.some((re) => re.test(tidy(ta.value, lang)));
          ta.disabled = go.disabled = hb.disabled = true; ta.classList.add(ok ? "ok" : "bad");
          report(ok, ta.value.trim(), ok ? [] : diagnose(ta.value, lang, cur));
        };
        go.onclick = check; ta.onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key === "Enter") check(); };
        const row = el("div", "cta-row"); row.append(go, hb);
        box.append(ta, row, hint, fb); ta.focus({ preventScroll: true });
      } else {
        const opts = el("div", "opts"); box.append(opts, fb);
        cur.o.forEach((t, n) => { const b = el("button", "opt", t); b.onclick = () => {
          opts.querySelectorAll("button").forEach((x, m) => { x.disabled = true; if (m === cur.a) x.classList.add("ok"); });
          if (n !== cur.a) b.classList.add("bad");
          report(n === cur.a, t); }; opts.appendChild(b); });
      }
    };
    async function finish() {
      const n = el("p", "msg"), total = qz.questions.length, pct = Math.round(score / total * 100), missed = log.filter((x) => !x.right);
      n.setAttribute("aria-live", "polite");
      const again = el("button", "btn btn-ghost", "Back to quizzes"); again.onclick = quizHome;
      box.append(el("h3", "", (retry ? "Practice round complete: " : "Quiz complete: ") + score + " / " + total), el("p", "", pct >= 80 ? "Excellent work. You clearly understand this topic." : pct >= 50 ? "Good progress. A little review of the missed questions will get you there." : "Keep going. Review the lesson, then try again. Every attempt makes it stick."));
      if (missed.length) {
        const rv = el("div", "review"); rv.append(el("h3", "", "What to review (" + missed.length + " missed)"));
        missed.forEach((x) => { const d = el("div", "rv-item"); d.append(el("p", "rv-q", x.q), el("p", "", "Your answer: " + x.mine), el("pre", "sample", x.answer), el("p", "tipline", "How to get better: " + (x.tip || "Review the matching lesson."))); rv.append(d); });
        box.append(rv);
        const rt = el("button", "btn", "Practice the " + missed.length + " I missed");
        rt.onclick = () => run({ code: qz.code, title: qz.title, lang: qz.lang, lesson: qz.lesson, questions: qz.questions.filter((q) => missed.some((x) => x.q === q.q)) }, true);
        box.append(rt);
      } else box.append(el("p", "", "You got every question right. Try another quiz to keep your streak going."));
      if (qz.lesson) { const a = el("a", "btn btn-ghost", "Open the lessons"); a.href = qz.lesson; box.append(a); }
      box.append(n, again);
      if (retry) return say(n, "Practice rounds are not scored. Your saved result stays as it was.");
      if (!me) return say(n, "Log in next time to save your score.");
      const { error } = await sb.from("results").insert({ quiz_code: qz.code, quiz_title: qz.title, student_id: me.id, student_name: me.name, score, total });
      say(n, error ? "Could not save your score: " + error.message : "Score saved. +" + score + " points.", !!error);
    }
    step();
  }

  /* ---------- Teacher ---------- */
  async function teacher() {
    const box = $("#teacher-app"); box.textContent = "Checking your login…"; await load(); box.replaceChildren();
    if (!me) { box.append(el("p", "", "Log in on the Account page to make quizzes.")); return; }
    const [t, title] = field("Quiz title", "text", "qt"), ta = el("textarea", "field"), note = el("p", "msg"), b = el("button", "btn", "Create quiz");
    ta.id = "qq"; ta.rows = 7; ta.placeholder = "One question per line:\nWhat does CSS stand for? | Cascading Style Sheets | Computer Style Sheets | Creative Style System | 1";
    const l = el("label", "", "Questions. Format: question | option | option | … | number of the correct option"); l.htmlFor = "qq";
    note.setAttribute("aria-live", "polite");
    b.onclick = async () => {
      const qs = ta.value.split("\n").map((x) => x.trim()).filter(Boolean).map((x) => { const p = x.split("|").map((y) => y.trim()); return { q: p[0], o: p.slice(1, -1), a: parseInt(p[p.length - 1], 10) - 1 }; });
      if (!title.value.trim() || !qs.length || qs.some((x) => x.o.length < 2 || !(x.a >= 0 && x.a < x.o.length))) return say(note, "Check each line: a question, at least two options, and a valid correct-option number.", 1);
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();
      const { error } = await sb.from("quizzes").insert({ code, title: title.value.trim(), questions: qs, created_by: me.id });
      error ? say(note, error.message, 1) : teacher();
    };
    box.append(el("h2", "", "Create a quiz"), t, l, ta, b, note, el("h2", "", "Your quizzes and results"));
    const { data: qz } = await sb.from("quizzes").select("code,title,created_at").order("created_at", { ascending: false });
    const { data: rs } = await sb.from("results").select("*").in("quiz_code", (qz || []).map((q) => q.code)).order("created_at", { ascending: false });
    if (!qz || !qz.length) { box.append(el("p", "", "No quizzes yet.")); return; }
    qz.forEach((q) => {
      const mine = (rs || []).filter((r) => r.quiz_code === q.code), avg = mine.length ? Math.round(mine.reduce((s, r) => s + r.score / r.total, 0) / mine.length * 100) : 0;
      box.append(el("h3", "", q.title + " · code " + q.code), el("p", "", mine.length + " submissions · average " + avg + "%"),
        table(["Student", "Score", "Date"], mine.map((r) => [r.student_name, r.score + " / " + r.total, new Date(r.created_at).toLocaleDateString()]), "No results yet. Share the code with students."));
    });
  }
  if ($("#auth-box")) account(); else if ($("#quiz-app")) quizHome(); else teacher();
})();
