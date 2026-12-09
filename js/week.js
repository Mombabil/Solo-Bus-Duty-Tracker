// recupere le nom du jour en lettre
import { getNameOfDayFromDate } from "./utils/getNameOfDayFromDate.js";
import { getCurrentWeek } from "./utils/getCurrentWeek.js";
import {
  convertStrToNum,
  toHHMM,
  calcAmp,
  getTotalsByType,
  groupDaysByWeeks,
  calculateWeekTotals,
} from "./utils/datasFormating.js";
// LE STATE (côté serveur)
import { getDays, saveDays, getWeeks, saveWeeks } from "./utils/storage.js";

const daysContainer = document.querySelector(".daysContainer");
const currentDate = document.getElementById("currentDate");

const weekRecapList = document.querySelector(".weekRecapList");

const driveTime = weekRecapList.querySelector(".drive .time");
const waitingTime = weekRecapList.querySelector(".waiting .time");
const totalWorkTime = weekRecapList.querySelector(".work .time");
const overrunTime = weekRecapList.querySelector(".ampl .time");

// LE STATE (côté front)
const state = { days: [], weeks: [] };

const setState = (newState) => {
  const updatedState = {
    ...state,
    ...newState,
  };

  state.days = updatedState.days;
  state.weeks = updateWeeklyStorage(state.days);

  saveDays(state.days);
  saveWeeks(state.weeks);

  render(currentDate.value);
};

// creation du storage des semaines
const updateWeeklyStorage = (days) => {
  // 1. Récupération des journées
  const finishedDays = days.filter((day) => day.isFinished);

  // 2. Regroupement par semaine
  const groupedWeeks = groupDaysByWeeks(finishedDays);

  console.log(groupedWeeks);

  // 3. Transformation en tableau et tri chronologique
  const weeklyData = Object.values(groupedWeeks).sort(
    (a, b) => a.year - b.year || a.week - b.week,
  );

  // 4. Calcul des totaux de chaques semaines
  weeklyData.forEach((week) => {
    week.totals = calculateWeekTotals(week.days);
  });

  // 5. Enregistrement dans le localStorage
  saveWeeks(weeklyData);

  return weeklyData;
};

// SELECTION DE LA SEMAINE A AFFICHER
// on recupere le numero de la semaine en cours
const today = new Date();
const currentWeek = getCurrentWeek(today);

const getWeek = (st) => {
  const weeks = st.weeks.map((week) => week.weekId);

  return [...new Set(weeks)];
};

const createListOfWeeks = (defaultWeek) => {
  currentDate.innerHTML = "";

  const listOfWeek = getWeek(state);

  if (!listOfWeek.includes(defaultWeek)) {
    listOfWeek.push(defaultWeek);
  }

  listOfWeek.sort();

  listOfWeek.forEach((weekId) => {
    const opt = document.createElement("option");

    opt.value = weekId;

    const [year, week] = weekId.split("-W");

    opt.textContent = `S${Number(week)} - ${year}`;

    if (weekId === defaultWeek) {
      opt.selected = true;
    }

    currentDate.appendChild(opt);
  });
};

// Creation de l'affichage des journées -----

// LA TIMELINE
// on crée une fonction qui transforme une durée d'activité en % pour créer une timeline sur 24h
const createSegment = (type, startTime, endTime) => {
  const width = endTime - startTime;

  const html = `
    <div class="segment ${type}" style="left: ${startTime}%; width: ${width}%;"></div>
  `;
  return html;
};
const generateHours = () => {
  const html = [];
  for (let h = 0; h <= 24; h += 2) {
    const percent = (h / 24) * 100;

    html.push(
      `<span style="left: ${Math.floor(percent)}%;">${h.toString().padStart(2, "0") + "h"}</span>`,
    );
  }
  return html.join("");
};

// LE RECALCUL DES TOTAUX APRES EDIT D'UNE OU PLUSIEURS DATAS
const editData = (dayId, dataId, dataStart, dataEnd) => {
  const newDays = state.days.map((day) => {
    if (day.id != dayId) return day;

    const updateDatas = day.datas.map((d) =>
      d.id === dataId
        ? {
            ...d,
            start: dataStart,
            end: dataEnd,
            amplitude: toHHMM(calcAmp(dataStart, dataEnd)),
            isEditing: false,
          }
        : d,
    );

    const totals = getTotalsByType(updateDatas);
    const amplitude = getDayAmplitude(updateDatas);

    const findStart = updateDatas.map((data) => data.start);
    const start = findStart[0];

    const findEnd = updateDatas.map((data) => data.end);
    const end = findEnd[findEnd.length - 1];

    return {
      ...day,
      start,
      end,
      datas: updateDatas,
      totals,
      amplitude,
    };
  });

  // on récupère la journée modifiée
  const updatedDay = newDays.find((day) => day.id === dayId);

  // on ne modifie que la partie du state qu'on veut changer
  setState({ days: newDays });
};
const getDayAmplitude = (datas) => {
  if (datas.length === 0) return "00:00";

  const starts = datas.map((d) => d.start);
  const ends = datas.map((d) => d.end);

  const minStart = starts.sort()[0];
  const maxEnd = ends.sort().reverse()[0];

  return toHHMM(calcAmp(minStart, maxEnd));
};

// AJOUT D'UNE ACTIVITÉ À UNE JOURNÉE
const addActivity = (dayId, activity) => {
  const newDays = state.days.map((day) => {
    if (day.id !== dayId) return day;

    // Création d'un identifiant unique
    let newId = Date.now();

    while (day.datas.some((data) => data.id === newId)) {
      newId++;
    }

    const newActivity = {
      id: newId,
      start: `${activity.start}:00`,
      end: `${activity.end}:00`,
      amplitude: toHHMM(calcAmp(activity.start, activity.end)),
      isFinished: true,
      type: activity.type,
      detail: activity.detail,
      isEditing: false,
    };

    // Ajout et classement chronologique
    const updateDatas = [...day.datas, newActivity].sort((a, b) =>
      a.start.localeCompare(b.start),
    );

    // Recalcul des totaux
    const totals = getTotalsByType(updateDatas);
    const amplitude = getDayAmplitude(updateDatas);

    return {
      ...day,
      start: updateDatas[0].start,
      end: updateDatas[updateDatas.length - 1].end,
      datas: updateDatas,
      totals,
      amplitude,
    };
  });

  setState({ days: newDays });
};
// SUPPRESSION D'UNE ACTIVITÉ
const deleteActivity = (dayId, dataId) => {
  const newDays = state.days.map((day) => {
    if (day.id !== dayId) return day;

    // Suppression de l'activité
    const updateDatas = day.datas.filter((data) => data.id !== dataId);

    // Recalcul des totaux
    const totals = getTotalsByType(updateDatas);
    const amplitude = getDayAmplitude(updateDatas);

    const starts = updateDatas.map((data) => data.start);
    const ends = updateDatas.map((data) => data.end);

    return {
      ...day,
      start: starts.length ? starts.sort()[0] : "00:00:00",
      end: ends.length ? ends.sort().reverse()[0] : "00:00:00",
      datas: updateDatas,
      totals,
      amplitude,
    };
  });

  setState({ days: newDays });
};

let jourOuvertId = null;
// LE RENDER
// .dayRecap dans une fonction pour alléger le render()
const createDayArticle = (day) => {
  // on crée une balise article pour chaque journée
  const article = document.createElement("article");
  article.classList.add("day");

  // .dayTitle
  // on crée les balises du titre
  const title = document.createElement("section");
  title.classList.add("dayTitle");
  title.classList.add("day-toggle");

  // un event permet d'ouvrir ou fermer les journée au clic
  title.addEventListener("click", () => {
    article.classList.toggle("ouvert");

    jourOuvertId = article.classList.contains("ouvert") ? day.id : null;
  });

  const toggleIcon = document.createElement("span");
  toggleIcon.classList.add("toggle-icon");
  toggleIcon.innerHTML = `
  <svg xmlns="http://www.w3.org/2000/svg"
       viewBox="0 0 24 24"
       aria-hidden="true">
    <path d="m6 9 6 6 6-6"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"/>
  </svg>
`;

  title.appendChild(toggleIcon);

  // on crée les 2 titres
  const h2 = document.createElement("h2");
  const h3 = document.createElement("h3");

  h2.textContent = `${getNameOfDayFromDate(day.date)} ${day.date.slice(0, 5)}`;
  h3.textContent = `${day.start.slice(0, 5).replace(":", "h")} - ${day.end.slice(0, 5).replace(":", "h")}`;

  title.appendChild(h2);
  title.appendChild(h3);

  // on crée la timelineWrapper
  const timelineWrapper = document.createElement("section");
  timelineWrapper.classList.add("timeline-wrapper");
  const timeline = document.createElement("div");
  timeline.classList.add("timeline");

  timeline.innerHTML = `
        ${day.datas
          .map(
            (data) =>
              `
                  ${createSegment(data.type, convertStrToNum(data.start), convertStrToNum(data.end))}
                `,
          )
          .join("")}
        `;

  timelineWrapper.appendChild(timeline);
  title.appendChild(timelineWrapper);

  // on ajoute a la timeline la partie timeline-hours
  const timelineHours = document.createElement("div");
  timelineHours.classList.add("timeline-hours");
  timelineHours.innerHTML = `${generateHours()}`;

  timelineWrapper.appendChild(timelineHours);

  // on ajoute le tout dans article
  article.appendChild(title);

  // .dayDetail
  // on crée les details de la journée
  const detail = document.createElement("section");
  detail.classList.add("dayDetail");
  detail.classList.add("day-cachee");

  // on crée chaque detail de la journée
  day.datas.forEach((data) => {
    const type = document.createElement("div");
    type.classList.add("type", `${data.type}`);

    const detailTitle = document.createElement("div");
    detailTitle.classList.add("title");

    const color = document.createElement("div");
    color.classList.add("color", `${data.type}`);

    detailTitle.appendChild(color);

    type.appendChild(detailTitle);

    const detailDescr = document.createElement("p");

    // ----- PARTIE CONCERNE PAR L'EDIT DE DATAS -----
    detailDescr.textContent = data.detail;

    type.appendChild(detailDescr);

    const time = document.createElement("p");
    time.classList.add("time");

    let startTime;
    let endTime;

    if (data.isEditing) {
      startTime = document.createElement("input");
      startTime.type = "time";
      startTime.value = data.start.slice(0, 5);
      startTime.classList.add("editable-start");

      endTime = document.createElement("input");
      endTime.type = "time";
      endTime.value = data.end.slice(0, 5);
      endTime.min = data.start.slice(0, 5);
      endTime.classList.add("editable-end");

      // ajout du bouton de validation
      const submitBtn = document.createElement("button");
      submitBtn.classList.add("editBtn");
      submitBtn.dataset.dayId = day.id;
      submitBtn.dataset.dataId = data.id;
      submitBtn.innerHTML = `
      <<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><!--!Font Awesome Free v7.2.0 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc.--><path d="M320 576C178.6 576 64 461.4 64 320C64 178.6 178.6 64 320 64C461.4 64 576 178.6 576 320C576 461.4 461.4 576 320 576zM320 112C205.1 112 112 205.1 112 320C112 434.9 205.1 528 320 528C434.9 528 528 434.9 528 320C528 205.1 434.9 112 320 112zM390.7 233.9C398.5 223.2 413.5 220.8 424.2 228.6C434.9 236.4 437.3 251.4 429.5 262.1L307.4 430.1C303.3 435.8 296.9 439.4 289.9 439.9C282.9 440.4 276 437.9 271.1 433L215.2 377.1C205.8 367.7 205.8 352.5 215.2 343.2C224.6 333.9 239.8 333.8 249.1 343.2L285.1 379.2L390.7 234z"/></svg>`;

      time.appendChild(startTime);
      time.appendChild(endTime);
      time.appendChild(submitBtn);
    } else {
      startTime = document.createElement("span");
      startTime.textContent = data.start.slice(0, 5).replace(":", "h");

      endTime = document.createElement("span");
      endTime.textContent = data.end.slice(0, 5).replace(":", "h");

      // ajout du bouton d'edition
      const editBtn = document.createElement("button");
      editBtn.classList.add("editBtn");
      editBtn.dataset.dayId = day.id;
      editBtn.dataset.dataId = data.id;
      editBtn.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><!--!Font Awesome Free v7.2.0 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc.--><path d="M505 122.9L517.1 135C526.5 144.4 526.5 159.6 517.1 168.9L488 198.1L441.9 152L471 122.9C480.4 113.5 495.6 113.5 504.9 122.9zM273.8 320.2L408 185.9L454.1 232L319.8 366.2C316.9 369.1 313.3 371.2 309.4 372.3L250.9 389L267.6 330.5C268.7 326.6 270.8 323 273.7 320.1zM437.1 89L239.8 286.2C231.1 294.9 224.8 305.6 221.5 317.3L192.9 417.3C190.5 425.7 192.8 434.7 199 440.9C205.2 447.1 214.2 449.4 222.6 447L322.6 418.4C334.4 415 345.1 408.7 353.7 400.1L551 202.9C579.1 174.8 579.1 129.2 551 101.1L538.9 89C510.8 60.9 465.2 60.9 437.1 89zM152 128C103.4 128 64 167.4 64 216L64 488C64 536.6 103.4 576 152 576L424 576C472.6 576 512 536.6 512 488L512 376C512 362.7 501.3 352 488 352C474.7 352 464 362.7 464 376L464 488C464 510.1 446.1 528 424 528L152 528C129.9 528 112 510.1 112 488L112 216C112 193.9 129.9 176 152 176L264 176C277.3 176 288 165.3 288 152C288 138.7 277.3 128 264 128L152 128z"/></svg>`;

      time.appendChild(startTime);
      time.appendChild(endTime);
      time.appendChild(editBtn);
    }

    // dataset (important)
    startTime.dataset.dayId = day.id;
    startTime.dataset.dataId = data.id;
    endTime.dataset.dayId = day.id;
    endTime.dataset.dataId = data.id;

    // ----- FIN DE PARTIE CONCERNE PAR L'EDIT DE DATAS -----

    // TEST -----
    // Bouton de suppression
    const deleteBtn = document.createElement("button");

    deleteBtn.classList.add("deleteActivityBtn");
    deleteBtn.dataset.dayId = day.id;
    deleteBtn.dataset.dataId = data.id;

    deleteBtn.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><!--!Font Awesome Free v7.3.1 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc.--><path d="M232.7 69.9C237.1 56.8 249.3 48 263.1 48L377 48C390.8 48 403 56.8 407.4 69.9L416 96L512 96C529.7 96 544 110.3 544 128C544 145.7 529.7 160 512 160L128 160C110.3 160 96 145.7 96 128C96 110.3 110.3 96 128 96L224 96L232.7 69.9zM128 208L512 208L512 512C512 547.3 483.3 576 448 576L192 576C156.7 576 128 547.3 128 512L128 208zM216 272C202.7 272 192 282.7 192 296L192 488C192 501.3 202.7 512 216 512C229.3 512 240 501.3 240 488L240 296C240 282.7 229.3 272 216 272zM320 272C306.7 272 296 282.7 296 296L296 488C296 501.3 306.7 512 320 512C333.3 512 344 501.3 344 488L344 296C344 282.7 333.3 272 320 272zM424 272C410.7 272 400 282.7 400 296L400 488C400 501.3 410.7 512 424 512C437.3 512 448 501.3 448 488L448 296C448 282.7 437.3 272 424 272z"/></svg>`;

    time.appendChild(deleteBtn);
    // ----- TEST

    type.appendChild(time);

    detail.appendChild(type);
  });

  // TEST -----
  // FORMULAIRE D'AJOUT D'ACTIVITÉ
  const addForm = document.createElement("form");
  addForm.classList.add("addActivityForm");

  // a corriger proprement
  addForm.innerHTML = `
  <h3>Ajouter une activité ?</h3>

  <select name="type" required>
    <option value="work">Conduite / Travail</option>
    <option value="waiting">Attente sur place</option>
    <option value="rest">Repos interservices</option>
  </select>

  <div class="activity-times">
    <label>
      De : 
      <input type="time" name="start" required>
    </label>

    <label>
      A : 
      <input type="time" name="end" required>
    </label>
  </div>

  <button type="submit"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><!--!Font Awesome Free v7.3.1 by @fontawesome - https://fontawesome.com License - https://fontawesome.com/license/free Copyright 2026 Fonticons, Inc.--><path d="M192 64C156.7 64 128 92.7 128 128L128 368L310.1 368L279.1 337C269.7 327.6 269.7 312.4 279.1 303.1C288.5 293.8 303.7 293.7 313 303.1L385 375.1C394.4 384.5 394.4 399.7 385 409L313 481C303.6 490.4 288.4 490.4 279.1 481C269.8 471.6 269.7 456.4 279.1 447.1L310.1 416.1L128 416.1L128 512.1C128 547.4 156.7 576.1 192 576.1L448 576.1C483.3 576.1 512 547.4 512 512.1L512 234.6C512 217.6 505.3 201.3 493.3 189.3L386.7 82.7C374.7 70.7 358.5 64 341.5 64L192 64zM453.5 240L360 240C346.7 240 336 229.3 336 216L336 122.5L453.5 240z"/></svg></button>
`;

  addForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const formData = new FormData(addForm);

    const selectType = addForm.querySelector('select[name="type"]');

    const activity = {
      type: formData.get("type"),
      detail: selectType.selectedOptions[0].textContent.trim(),
      start: formData.get("start"),
      end: formData.get("end"),
    };

    // Vérification des horaires
    if (activity.end <= activity.start) {
      alert("L'heure de fin doit être supérieure à l'heure de début.");
      return;
    }

    addActivity(day.id, activity);
  });

  detail.appendChild(addForm);
  // ----- TEST

  // on l'ajoute dans article a la suite de title
  article.appendChild(detail);

  // .dayRecap
  const recap = document.createElement("section");
  recap.classList.add("dayRecap");
  recap.classList.add("day-cachee");

  const ul = document.createElement("ul");

  // config des éléments (🔥 clé de l'amélioration)
  const recapConfig = [
    { label: "Travail", value: day.totals.work, className: "work" },
    { label: "Attente", value: day.totals.waiting, className: "waiting" },
    { label: "Repos", value: day.totals.rest, className: "rest" },
    { label: "Amplitude", value: day.amplitude, className: "amp" },
  ];

  // génération dynamique
  recapConfig.forEach((item) => {
    ul.appendChild(createRecapItem(item.label, item.value, item.className));
  });

  recap.appendChild(ul);
  article.appendChild(recap);

  return article;
};
const createRecapItem = (label, value, className) => {
  const li = document.createElement("li");

  const h3 = document.createElement("h3");
  h3.innerHTML = `<span>${label} : </span>${value.replace(":", "h")}`;

  const timeline = document.createElement("div");
  timeline.classList.add("timeline");

  const bar = document.createElement("div");
  bar.classList.add(className);
  bar.style.width = `${convertStrToNum(value)}%`;

  timeline.appendChild(bar);
  li.appendChild(h3);
  li.appendChild(timeline);

  return li;
};
const render = (weekId) => {
  // on recupere toutes les journées qui ont la même semaine que la semaine en cours
  const daysOfSelectedWeek = state.days.filter(
    (day) => `${day.year}-W${String(day.week).padStart(2, "0")}` === weekId,
  );

  // weekRecapContainer -----
  const selectedWeek = state.weeks.find((week) => week.weekId === weekId);

  if (selectedWeek) {
    driveTime.textContent = selectedWeek.totals.work.replace(":", "h");
    waitingTime.textContent = selectedWeek.totals.waiting.replace(":", "h");
    totalWorkTime.textContent = selectedWeek.totals.tte.replace(":", "h");
    overrunTime.textContent = selectedWeek.totals.overrunAmp.replace(":", "h");
  } else {
    driveTime.textContent = "00h00";
    waitingTime.textContent = "00h00";
    totalWorkTime.textContent = "00h00";
    overrunTime.textContent = "00h00";
  }
  // ----- weekRecapContainer

  // daysContainer -----
  daysContainer.innerHTML = "";

  const fragmentDay = document.createDocumentFragment();

  if (daysOfSelectedWeek.length === 0) {
    const noDaysInSelectedWeek = document.createElement("p");
    noDaysInSelectedWeek.classList.add("noDays");
    noDaysInSelectedWeek.textContent =
      "Vous n'avez pas encore créé de journées dans la semaine " + week;

    fragmentDay.appendChild(noDaysInSelectedWeek);
  }

  daysOfSelectedWeek.forEach((day) => {
    // la journée en cours n'apparait que lorsqu'elle est terminée
    if (day.isFinished) {
      const article = createDayArticle(day);

      // on garde les journées ouvertes enregistré au moment du rerender
      if (day.id === jourOuvertId) {
        article.classList.add("ouvert");
      }

      fragmentDay.appendChild(article);
    }
  });

  daysContainer.appendChild(fragmentDay);
  // ----- daysContainer
};

// LES EVENTS LISTENER
currentDate.addEventListener("change", (e) => {
  const selectedWeek = e.target.value;
  console.log("Nouvelle semaine sélectionnée :", selectedWeek);

  // mettre à jour l'affichage selon la semaine choisie
  render(selectedWeek);
});

// passage du mode lecture au mode edit des datas
daysContainer.addEventListener("click", (e) => {
  // delete
  const btnDelete = e.target.closest(".deleteActivityBtn");

  if (btnDelete) {
    const dayId = Number(btnDelete.dataset.dayId);
    const dataId = Number(btnDelete.dataset.dataId);

    if (!confirm("Supprimer cette activité ?")) return;

    deleteActivity(dayId, dataId);
    return;
  }
  // edit
  const btnEdit = e.target.closest(".editBtn");
  if (!btnEdit) return;

  const day = state.days.find((d) => d.id == btnEdit.dataset.dayId);
  if (!day) return;
  const data = day.datas.find((d) => d.id == btnEdit.dataset.dataId);
  if (!data) return;

  // si on est en train de valider (passage de input -> span)
  if (data.isEditing) {
    const startInput = btnEdit.parentElement.querySelector(
      "input.editable-start",
    );
    const endInput = btnEdit.parentElement.querySelector("input.editable-end");

    if (startInput && endInput) {
      if (endInput.value < startInput.value) {
        // endInput.classList.add("error");
        endInput.setCustomValidity("h début <  h fin");
        endInput.reportValidity();

        return;
      }
      // on met à jour le state avec les nouvelles valeurs
      editData(day.id, data.id, startInput.value, endInput.value);
    }
  }

  data.isEditing = !data.isEditing;

  render(currentDate.value);
});

// ----- Creation de l'affichage des journées

// INITIALISATION
function init() {
  try {
    state.days = getDays();
    state.weeks = updateWeeklyStorage(state.days);
  } catch (error) {
    console.error("Erreur lors du chargement des données");
  }

  const currentWeekKey = `${today.getFullYear()}-W${String(currentWeek).padStart(2, "0")}`;

  createListOfWeeks(currentWeekKey);
  render(currentWeekKey);
}

init();
