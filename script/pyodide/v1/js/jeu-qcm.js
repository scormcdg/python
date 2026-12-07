/*
 * QCM dans le jeu Robi : ajoute un onglet « QCM » après les niveaux, quand le fichier d'exercices
 * du paquet définit window.QCM. Chargé par charger.js seulement dans ce cas.
 *
 * window.QCM = {
 *   titre, consignes (HTML),
 *   onglet : texte de l'onglet (facultatif, "QCM" par défaut),
 *   partie : nom de la partie dans le viewer (facultatif, "QCM" par défaut),
 *   questions: [{ id: "q1", c: "catégorie", q: "énoncé", o: ["proposition", …], a: numéro de la bonne dans o }]
 * }
 *
 * Les réponses sont gardées dans l'état du jeu (enregistré dans Moodle comme le code des niveaux)
 * et ajoutées à l'envoi vers Neon, dans la même ligne que les niveaux Robi (champ « partie »).
 * Aucune correction n'est affichée à l'élève.
 *
 * Utilise les points d'accroche de jeu-app.js : window.SERIE_EXTENSION = { init, onglets, niveau, avantEnvoi }.
 */
(function () {
  "use strict";

  var LETTRES = "ABCDEFGH";
  var api = null, panneau = null, bouton = null, actif = false;

  function questions() { return (window.QCM && window.QCM.questions) || []; }
  function reglage(nom, defaut) { return (window.QCM && window.QCM[nom]) || defaut; }
  function esc(t) {
    return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  function melange(n) {
    var a = []; for (var i = 0; i < n; i++) a.push(i);
    for (var j = n - 1; j > 0; j--) { var k = Math.floor(Math.random() * (j + 1)), t = a[j]; a[j] = a[k]; a[k] = t; }
    return a;
  }

  /* État : ordre des questions et des propositions (tiré une fois par élève), réponses (numéro de la proposition dans o) */
  function etat() {
    var s = api.state;
    if (!s.qcm) s.qcm = { ordre: [], options: {}, rep: {} };
    var q = s.qcm, ids = questions().map(function (x) { return x.id; });
    q.ordre = (q.ordre || []).filter(function (id) { return ids.indexOf(id) >= 0; });
    var manquent = ids.filter(function (id) { return q.ordre.indexOf(id) < 0; });
    melange(manquent.length).forEach(function (i) { q.ordre.splice(Math.floor(Math.random() * (q.ordre.length + 1)), 0, manquent[i]); });
    questions().forEach(function (x) {
      var o = q.options[x.id];
      if (!o || o.length !== x.o.length) q.options[x.id] = melange(x.o.length);
    });
    q.rep = q.rep || {};
    return q;
  }
  function parId(id) { return questions().filter(function (x) { return x.id === id; })[0]; }
  function nbReponses() {
    var q = etat();
    return questions().filter(function (x) { return q.rep[x.id] != null; }).length;
  }
  function majBouton() {
    if (bouton) bouton.firstChild.textContent = reglage("onglet", "QCM") + " (" + nbReponses() + "/" + questions().length + ")";
  }

  function style() {
    var s = document.createElement("style");
    s.textContent =
      ".qcm { max-width: 900px; margin: 0 auto 32px; padding: 0 16px; }" +
      ".qcm-intro { background: #f5f7fb; border: 1px solid #cfd8e6; border-radius: 8px; padding: 10px 16px; margin: 12px 0 16px; }" +
      ".qcm-question { border: 1px solid #d8dee9; border-radius: 8px; padding: 12px 16px; margin: 0 0 12px; background: #fff; }" +
      ".qcm-question.repondue { border-left: 5px solid #2a4ba0; }" +
      ".qcm-question h3 { margin: 0 0 8px; font-size: 1rem; }" +
      ".qcm-question h3 .num { color: #2a4ba0; margin-right: 6px; }" +
      ".qcm-option { display: flex; gap: 8px; align-items: flex-start; padding: 6px 8px; border-radius: 6px; cursor: pointer; }" +
      ".qcm-option:hover { background: #f0f3fa; }" +
      ".qcm-option input { margin-top: 3px; }" +
      ".qcm-option .lettre { font-weight: 600; min-width: 1.4em; }" +
      ".qcm-bilan { text-align: center; color: #555; margin: 8px 0 0; }";
    document.head.appendChild(s);
  }

  function construire() {
    var q = etat();
    panneau = document.createElement("section");
    panneau.className = "qcm";
    panneau.hidden = true;
    var h = "<h2>" + esc(reglage("titre", "QCM")) + "</h2>" +
      "<div class='qcm-intro'>" + reglage("consignes", "") + "</div>";
    q.ordre.forEach(function (id, n) {
      var x = parId(id), ordre = q.options[id];
      h += "<fieldset class='qcm-question" + (q.rep[id] != null ? " repondue" : "") + "' data-id='" + esc(id) + "' style='margin:0 0 12px'>" +
        "<h3><span class='num'>" + (n + 1) + ".</span>" + esc(x.q) + "</h3>";
      ordre.forEach(function (k, pos) {
        h += "<label class='qcm-option'><input type='radio' name='qcm-" + esc(id) + "' value='" + k + "'" +
          (q.rep[id] === k ? " checked" : "") + "><span class='lettre'>" + LETTRES[pos] + ".</span><span>" + esc(x.o[k]) + "</span></label>";
      });
      h += "</fieldset>";
    });
    h += "<p class='qcm-bilan'></p>";
    panneau.innerHTML = h;
    panneau.addEventListener("change", function (e) {
      var r = e.target;
      if (!r || r.type !== "radio") return;
      var bloc = r.closest(".qcm-question");
      etat().rep[bloc.getAttribute("data-id")] = +r.value;
      bloc.classList.add("repondue");
      api.sauver();
      majBouton();
      bilan();
    });
    api.onglets.parentNode.insertBefore(panneau, api.onglets.nextSibling);
    bilan();
  }
  function bilan() {
    var n = nbReponses(), t = questions().length;
    panneau.querySelector(".qcm-bilan").textContent = n === t
      ? "Vous avez répondu aux " + t + " questions. N'oubliez pas d'envoyer vos résultats."
      : "Questions répondues : " + n + " sur " + t + ".";
  }

  function afficher() {
    if (api.occupe()) return;
    actif = true;
    api.espace.style.display = "none";
    panneau.hidden = false;
    Array.prototype.forEach.call(api.onglets.querySelectorAll(".onglet"), function (b) {
      b.setAttribute("aria-selected", b === bouton ? "true" : "false");
    });
    window.scrollTo(0, 0);
  }
  function cacher() {
    actif = false;
    if (panneau) panneau.hidden = true;
    if (api) api.espace.style.display = "";
  }

  /* Texte de l'envoi : une ligne par question, avec les propositions dans l'ordre vu par l'élève */
  function resultats() {
    var q = etat(), out = [];
    questions().forEach(function (x) {
      var ordre = q.options[x.id];
      var props = ordre.map(function (k, pos) { return LETTRES[pos] + ". " + x.o[k]; });
      var choix = q.rep[x.id], juste = choix === x.a;
      var num = /^q(\d+)$/i.test(x.id) ? "Q" + x.id.slice(1) : x.id;
      out.push({
        id: x.id, titre: num + " – " + x.c, partie: reglage("partie", "QCM"), categorie: x.c,
        question: x.q, propositions: props,
        reponse: choix == null ? "" : props[ordre.indexOf(choix)],
        bonne_reponse: props[ordre.indexOf(x.a)],
        juste: juste, tests: [juste ? 1 : 0]
      });
    });
    return out;
  }

  window.SERIE_EXTENSION = {
    init: function (a) {
      api = a;
      if (!questions().length) return;
      style();
      construire();
      api.sauver();
    },
    onglets: function (nav) {
      if (!questions().length || !api) return;
      bouton = document.createElement("button");
      bouton.type = "button";
      bouton.className = "onglet";
      bouton.setAttribute("role", "tab");
      bouton.appendChild(document.createTextNode(""));
      bouton.title = reglage("titre", "QCM");
      bouton.style.marginLeft = "12px";
      bouton.addEventListener("click", afficher);
      nav.appendChild(bouton);
      majBouton();
      if (actif) afficher();
    },
    niveau: cacher,
    avantEnvoi: function (envoi) {
      if (!questions().length) return;
      envoi.exercices.forEach(function (x) { if (!x.partie) x.partie = "Robi"; });
      var qcm = resultats();
      envoi.exercices = envoi.exercices.concat(qcm);
      envoi.quiz = true;
      var robi = envoi.exercices.filter(function (x) { return x.partie === "Robi"; });
      envoi.scores = { Robi: { justes: robi.filter(function (x) { return x.tests && x.tests[0]; }).length, total: robi.length } };
      envoi.scores[reglage("partie", "QCM")] = { justes: qcm.filter(function (x) { return x.juste; }).length, total: qcm.length,
        repondues: qcm.filter(function (x) { return x.reponse; }).length };
    }
  };
})();
