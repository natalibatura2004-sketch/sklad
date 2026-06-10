// ── Constants ──────────────────────────────────────────────────────────────
const BASE_DATE      = new Date(2026, 5, 9); // 09.06.2026
const STANDARD_HOURS = 10.5;                 // 09:30 – 20:00
const MONTHS_RU = ["Январь","Февраль","Март","Апрель","Май","Июнь",
                   "Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const DAYS_RU   = ["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
const DAYS_SHORT= ["вс","пн","вт","ср","чт","пт","сб"];

const DEFAULT_SCHEDULES = {
  "Сухроб":      [1,1,1,1,1,0,0],
  "Иван":        [0,0,1,1,1,1,1],
  "Александр":   [1,1,1,1,1,0,0],
  "Максим":      [1,1,1,1,0,0,1],
  "Вера":        [1,1,1,0,0,1,1],
  "Чодура":      [1,1,0,0,1,1,1],
  "Мухамед Али": [1,0,0,1,1,1,1],
  "Чинчи":       [1,1,1,1,1,1,0],
};

const DEFAULT_EMPLOYEES = [
  {id:"suhrob",   name:"Сухроб",      rate:4500, otRate:450, senior:true,  color:"#E67E22"},
  {id:"ivan",     name:"Иван",        rate:4500, otRate:450, senior:true,  color:"#D35400"},
  {id:"alex",     name:"Александр",   rate:4000, otRate:400, senior:false, color:"#27AE60"},
  {id:"maxim",    name:"Максим",      rate:4000, otRate:400, senior:false, color:"#2980B9"},
  {id:"vera",     name:"Вера",        rate:4000, otRate:400, senior:false, color:"#8E44AD"},
  {id:"chodura",  name:"Чодура",      rate:4000, otRate:400, senior:false, color:"#16A085"},
  {id:"muhamed",  name:"Мухамед Али", rate:4000, otRate:400, senior:false, color:"#2471A3"},
  {id:"chinchi",  name:"Чинчи",       rate:4000, otRate:400, senior:false, color:"#7CB342"},
];

// ── State ──────────────────────────────────────────────────────────────────
let state = {
  viewYear:  new Date().getFullYear(),
  viewMonth: new Date().getMonth(),
  activeTab: "schedule",
  selectedEmp: null,
  employees: [],
  schedules: {},   // name -> [7 bools]
  timeLog: {},     // "empId_YYYY-MM-DD" -> {arrive, leave, note}
};

// ── Storage ────────────────────────────────────────────────────────────────
function saveState() {
  try {
    localStorage.setItem("warehouse_v2", JSON.stringify({
      employees: state.employees,
      schedules: state.schedules,
      timeLog:   state.timeLog,
    }));
  } catch(e) {}
}
function loadState() {
  try {
    const raw = localStorage.getItem("warehouse_v2");
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved.employees && saved.employees.length) state.employees = saved.employees;
    if (saved.schedules) state.schedules = saved.schedules;
    if (saved.timeLog)   state.timeLog   = saved.timeLog;
  } catch(e) {}
}

// ── Helpers ────────────────────────────────────────────────────────────────
function isWorkDay(empName, date) {
  const cycle = state.schedules[empName] || DEFAULT_SCHEDULES[empName] || [1,1,1,1,1,0,0];
  const diff = Math.floor((date - BASE_DATE) / 86400000);
  return !!cycle[((diff % 7) + 7) % 7];
}
function daysInMonth(y, m) { return new Date(y, m+1, 0).getDate(); }
function getDays(y, m) {
  return Array.from({length: daysInMonth(y,m)}, (_,i) => new Date(y,m,i+1));
}
function logKey(empId, date) {
  return `${empId}_${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
function getLog(empId, date) { return state.timeLog[logKey(empId,date)] || {}; }
function setLog(empId, date, field, value) {
  const k = logKey(empId, date);
  if (!state.timeLog[k]) state.timeLog[k] = {};
  state.timeLog[k][field] = value;
  saveState();
}
function parseTime(str) {
  if (!str) return null;
  const [h,m] = str.split(":").map(Number);
  return isNaN(h)||isNaN(m) ? null : h + m/60;
}
function calcHours(empId, date) {
  const log = getLog(empId, date);
  const a = parseTime(log.arrive), l = parseTime(log.leave);
  if (a===null||l===null) return null;
  let h = l - a; if (h < 0) h += 24;
  return h;
}
function fmtHours(h) {
  if (h===null||h===undefined) return "—";
  const hrs = Math.floor(h), mins = Math.round((h-hrs)*60);
  return mins > 0 ? `${hrs}ч ${mins}м` : `${hrs}ч`;
}
function fmtMoney(n) { return n.toLocaleString("ru-RU") + " ₽"; }
function uid() { return Math.random().toString(36).slice(2,8); }

// ── Salary calc ────────────────────────────────────────────────────────────
function calcSalary(emp, year, month) {
  const days = getDays(year, month);
  let workedDays=0, scheduledDays=0, totalHours=0, otHours=0;
  days.forEach(d => {
    if (isWorkDay(emp.name, d)) scheduledDays++;
    const h = calcHours(emp.id, d);
    if (h !== null) {
      workedDays++;
      totalHours += h;
      const ot = h - STANDARD_HOURS;
      if (ot > 0) otHours += ot;
    }
  });
  const base = workedDays * emp.rate;
  const otPay = Math.round(otHours * emp.otRate);
  return {workedDays, scheduledDays, totalHours, otHours, base, otPay, total: base+otPay};
}

// ── RENDER: SCHEDULE ───────────────────────────────────────────────────────
function renderSchedule() {
  const {viewYear: y, viewMonth: m} = state;
  const days = getDays(y, m);
  const emps = state.employees;

  let html = `<div class="card"><div class="tbl-wrap"><table>
    <thead>
      <tr>
        <th style="text-align:left;min-width:150px">Сотрудник</th>
        <th>₽/день</th>
        ${days.map(d => {
          const we = d.getDay()===0||d.getDay()===6;
          return `<th style="${we?'background:#5D3A00':''}" title="${DAYS_RU[d.getDay()]} ${d.getDate()}">
            <div class="${we?'wd-we':''}">${d.getDate()}</div>
            <div style="font-size:9px;font-weight:400">${DAYS_SHORT[d.getDay()]}</div>
          </th>`;
        }).join("")}
        <th>Раб. дней</th>
      </tr>
    </thead>
    <tbody>`;

  emps.forEach(emp => {
    const workDays = days.filter(d => isWorkDay(emp.name, d)).length;
    html += `<tr>
      <td class="name-cell ${emp.senior?'senior':''}">
        <span class="dot" style="background:${emp.color}"></span>${emp.name}
      </td>
      <td style="color:var(--text-2);font-size:12px">${emp.rate.toLocaleString()}</td>`;
    days.forEach(d => {
      const work = isWorkDay(emp.name, d);
      const we   = d.getDay()===0||d.getDay()===6;
      const hasLog = getLog(emp.id, d).arrive;
      if (work) {
        html += `<td class="cell-work" title="${emp.name} работает">${hasLog?'✓':'·'}</td>`;
      } else {
        html += `<td class="${we?'cell-weekend':'cell-rest'}"></td>`;
      }
    });
    html += `<td style="font-weight:700;color:var(--blue)">${workDays}</td></tr>`;
  });

  // totals row
  html += `<tr class="totals-row"><th style="text-align:left">Итого на смене</th><th></th>`;
  days.forEach(d => {
    const cnt = emps.filter(e => isWorkDay(e.name, d)).length;
    html += `<th class="${cnt>=6?'cell-total-good':'cell-total-warn'}">${cnt}</th>`;
  });
  html += `<th></th></tr></tbody></table></div>`;

  // legend
  html += `<div class="card-body">
    <div class="legend">
      <div class="legend-item"><div class="legend-swatch" style="background:var(--work-bg)"></div> Рабочий день</div>
      <div class="legend-item"><div class="legend-swatch" style="background:var(--we-bg)"></div> Суббота / Воскресенье</div>
      <div class="legend-item"><div class="legend-swatch" style="background:var(--rest-bg)"></div> Выходной</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#1B7A3E"></div> 6+ человек на смене</div>
      <div class="legend-item"><div class="legend-swatch" style="background:#C0392B"></div> Менее 6 человек</div>
    </div>
  </div></div>`;

  document.getElementById("tab-schedule").innerHTML = html;
}

// ── RENDER: TABEL ─────────────────────────────────────────────────────────
function renderTabel() {
  const {viewYear: y, viewMonth: m, selectedEmp} = state;
  const emps = state.employees;
  if (!emps.length) {
    document.getElementById("tab-tabel").innerHTML = `<p style="color:var(--text-3);padding:20px">Нет сотрудников</p>`;
    return;
  }
  const emp = emps.find(e=>e.id===selectedEmp) || emps[0];
  if (!state.selectedEmp) state.selectedEmp = emp.id;

  const days = getDays(y, m);
  let totalH=0, totalOT=0, workedDays=0;

  // emp selector
  let sel = `<div class="emp-selector">`;
  emps.forEach(e => {
    sel += `<button class="emp-btn${e.id===emp.id?' active':''}"
      style="${e.id===emp.id?`background:${e.color};border-color:${e.color}`:''}"
      onclick="selectEmp('${e.id}')">
      <span class="dot" style="background:${e.id===emp.id?'rgba(255,255,255,.7)':e.color}"></span>
      ${e.name}
    </button>`;
  });
  sel += `</div>`;

  // table
  let tbl = `<div class="card">
    <div class="card-header">
      <div style="display:flex;align-items:center;gap:10px">
        <div class="dot" style="background:${emp.color};width:12px;height:12px"></div>
        <span class="card-title">${emp.name}</span>
        <span style="font-size:12px;color:var(--text-3)">${emp.rate.toLocaleString()} ₽/день · ОТ ${emp.otRate} ₽/ч</span>
      </div>
    </div>
    <div class="tbl-wrap"><table>
    <thead>
      <tr>
        <th style="text-align:left;min-width:70px">Дата</th>
        <th>День</th>
        <th>График</th>
        <th>Приход</th>
        <th>Уход</th>
        <th>Часов</th>
        <th>Сверхурочные</th>
        <th>Примечание</th>
      </tr>
    </thead><tbody>`;

  days.forEach(d => {
    const work = isWorkDay(emp.name, d);
    const we   = d.getDay()===0||d.getDay()===6;
    const log  = getLog(emp.id, d);
    const h    = calcHours(emp.id, d);
    const ot   = h !== null ? Math.max(0, h - STANDARD_HOURS) : 0;
    const isOT = ot > 0;

    if (h !== null) { totalH += h; totalOT += ot; workedDays++; }

    // row class
    let rowCls = we ? "row-weekend" : (work ? "row-work" : "row-rest");
    if (emp.senior && work) rowCls = "row-senior";
    if (isOT) rowCls = "row-ot";

    const dd = String(d.getDate()).padStart(2,"0");
    const mm = String(d.getMonth()+1).padStart(2,"0");
    const dk = logKey(emp.id, d);

    tbl += `<tr class="${rowCls}">
      <td style="text-align:left;font-weight:600;${we?'color:#C0392B':''}">${dd}.${mm}</td>
      <td style="${we?'color:#C0392B;font-weight:600':'color:var(--text-2)'}">${DAYS_RU[d.getDay()]}</td>
      <td>${work ? `<span class="badge-work">Работа</span>` : `<span class="badge-rest">Выходной</span>`}</td>
      <td>
        <input type="time" value="${log.arrive||''}"
          onchange="onTimeChange('${emp.id}','${dk}','arrive',this.value)"
          style="border-color:${log.arrive?emp.color:''}">
      </td>
      <td>
        <input type="time" value="${log.leave||''}"
          onchange="onTimeChange('${emp.id}','${dk}','leave',this.value)"
          style="border-color:${log.leave?emp.color:''}">
      </td>
      <td style="font-weight:${h!==null?'600':'400'};color:${h!==null?'var(--green)':'var(--text-3)'}">
        ${h!==null ? fmtHours(h) : '—'}
      </td>
      <td style="font-weight:${isOT?'700':'400'};color:${isOT?'var(--amber)':'var(--text-3)'}">
        ${isOT ? `<span class="badge-extra">+${fmtHours(ot)}</span>` : '—'}
      </td>
      <td>
        <input type="text" class="note-input" value="${log.note||''}"
          placeholder="примечание…"
          onchange="onNoteChange('${emp.id}','${dk}',this.value)">
      </td>
    </tr>`;
  });

  tbl += `</tbody>
    <tfoot>
      <tr class="totals-row">
        <th colspan="3" style="text-align:left">Итого за месяц</th>
        <th colspan="2">${workedDays} раб. дней</th>
        <th>${fmtHours(totalH)}</th>
        <th style="color:#FFD080">${totalOT>0?'+'+fmtHours(totalOT):'—'}</th>
        <th></th>
      </tr>
    </tfoot>
  </table></div></div>`;

  document.getElementById("tab-tabel").innerHTML = sel + tbl;
}

// ── RENDER: SALARY ─────────────────────────────────────────────────────────
function renderSalary() {
  const {viewYear: y, viewMonth: m} = state;
  const emps = state.employees;

  let totalFOT=0, totalOTPay=0, totalWorked=0;
  let cards = `<div class="salary-grid">`;

  emps.forEach(emp => {
    const s = calcSalary(emp, y, m);
    totalFOT    += s.total;
    totalOTPay  += s.otPay;
    totalWorked += s.workedDays;

    const initials = emp.name.split(" ").map(w=>w[0]).join("").slice(0,2).toUpperCase();
    cards += `<div class="sal-card">
      <div class="sal-card-head">
        <div class="sal-avatar" style="background:${emp.color}">${initials}</div>
        <div>
          <div class="sal-name">${emp.name}</div>
          <div class="sal-rate">${emp.rate.toLocaleString()} ₽/день · ОТ ${emp.otRate} ₽/ч</div>
        </div>
        ${emp.senior ? `<span class="sal-badge" style="color:#D35400;border-color:#D35400;background:#FFF3E6">Старший</span>` : ''}
      </div>
      <div class="sal-stats">
        <div class="sal-stat">
          <div class="sal-stat-label">По графику</div>
          <div class="sal-stat-value">${s.scheduledDays} дн</div>
        </div>
        <div class="sal-stat">
          <div class="sal-stat-label">Отработано</div>
          <div class="sal-stat-value" style="color:var(--green)">${s.workedDays} дн</div>
        </div>
        <div class="sal-stat">
          <div class="sal-stat-label">Часов всего</div>
          <div class="sal-stat-value" style="color:var(--blue)">${fmtHours(s.totalHours)}</div>
        </div>
        <div class="sal-stat">
          <div class="sal-stat-label">Сверхурочные</div>
          <div class="sal-stat-value" style="color:var(--amber)">${s.otHours>0?fmtHours(s.otHours):'—'}</div>
        </div>
      </div>
      <hr class="sal-divider">
      <div class="sal-row">
        <span class="sal-row-label">Оклад (${s.workedDays} × ${emp.rate.toLocaleString()} ₽)</span>
        <span class="sal-row-value">${fmtMoney(s.base)}</span>
      </div>
      ${s.otPay>0 ? `<div class="sal-row">
        <span class="sal-row-label" style="color:var(--amber)">Сверхурочные (×1)</span>
        <span class="sal-row-value" style="color:var(--amber)">+${fmtMoney(s.otPay)}</span>
      </div>` : ''}
      <div class="sal-total-row">
        <span class="sal-total-label">Итого</span>
        <span class="sal-total-value">${fmtMoney(s.total)}</span>
      </div>
    </div>`;
  });
  cards += `</div>`;

  const summary = `<div class="summary-bar">
    <div>
      <div class="summary-item-label">Фонд оплаты труда</div>
      <div class="summary-item-value" style="color:var(--blue)">${fmtMoney(totalFOT)}</div>
    </div>
    <div>
      <div class="summary-item-label">Сверхурочные итого</div>
      <div class="summary-item-value" style="color:var(--amber)">${fmtMoney(totalOTPay)}</div>
    </div>
    <div>
      <div class="summary-item-label">Всего отработано дней</div>
      <div class="summary-item-value" style="color:var(--green)">${totalWorked}</div>
    </div>
    <div>
      <div class="summary-item-label">Данные внесены</div>
      <div class="summary-item-value">${emps.filter(e=>calcSalary(e,y,m).workedDays>0).length} из ${emps.length}</div>
    </div>
  </div>`;

  document.getElementById("tab-salary").innerHTML = cards + summary;
}

// ── RENDER: EMPLOYEES ─────────────────────────────────────────────────────
function renderEmployees() {
  const emps = state.employees;

  const form = `<div class="emp-form">
    <h3>Добавить сотрудника</h3>
    <div class="form-row">
      <div class="form-group">
        <label>Имя</label>
        <input type="text" id="newName" placeholder="Имя Фамилия">
      </div>
      <div class="form-group">
        <label>Ставка ₽/день</label>
        <input type="number" id="newRate" value="4000" min="0">
      </div>
      <div class="form-group">
        <label>Сверхур. ₽/час</label>
        <input type="number" id="newOtRate" value="400" min="0">
      </div>
      <div class="form-group">
        <label>Тип</label>
        <select id="newSenior">
          <option value="0">Сотрудник</option>
          <option value="1">Старший</option>
        </select>
      </div>
      <div class="form-group">
        <label>Цвет</label>
        <input type="color" id="newColor" value="#3498DB" style="width:60px;height:36px;padding:2px;cursor:pointer;border-radius:6px;border:1px solid var(--border-md)">
      </div>
      <button class="btn-primary" onclick="addEmployee()">+ Добавить</button>
    </div>
  </div>`;

  let table = `<div class="card"><div class="tbl-wrap"><table>
    <thead><tr>
      <th style="width:36px"></th>
      <th style="text-align:left">Сотрудник</th>
      <th>Тип</th>
      <th>₽/день</th>
      <th>ОТ ₽/час</th>
      <th>Выходных дней / нед.</th>
      <th>Действие</th>
    </tr></thead><tbody>`;

  emps.forEach(emp => {
    const restDays = (state.schedules[emp.name]||DEFAULT_SCHEDULES[emp.name]||[]).filter(x=>!x).length;
    table += `<tr>
      <td style="background:${emp.color};width:8px;padding:0"></td>
      <td class="name-cell ${emp.senior?'senior':''}">${emp.name}</td>
      <td style="font-size:12px;color:${emp.senior?'#D35400':'var(--text-2)'}">
        ${emp.senior?'Старший':'Сотрудник'}
      </td>
      <td style="font-weight:600">${emp.rate.toLocaleString()} ₽</td>
      <td style="color:var(--amber)">${emp.otRate} ₽</td>
      <td style="color:var(--text-2)">${restDays} дн / 7</td>
      <td><button class="btn-danger" onclick="removeEmployee('${emp.id}')">Удалить</button></td>
    </tr>`;
  });

  table += `</tbody></table></div></div>`;

  document.getElementById("tab-employees").innerHTML = form + table;
}

// ── EVENT HANDLERS ─────────────────────────────────────────────────────────
function onTimeChange(empId, dateKey, field, value) {
  // dateKey = "empId_YYYY-MM-DD"
  const parts = dateKey.split("_")[1].split("-");
  const date  = new Date(+parts[0], +parts[1]-1, +parts[2]);
  setLog(empId, date, field, value);
  // re-render tabel to update hours/OT display
  renderTabel();
  renderSalary();
}
function onNoteChange(empId, dateKey, value) {
  const parts = dateKey.split("_")[1].split("-");
  const date  = new Date(+parts[0], +parts[1]-1, +parts[2]);
  setLog(empId, date, "note", value);
  saveState();
}
function selectEmp(id) {
  state.selectedEmp = id;
  renderTabel();
}
function addEmployee() {
  const name   = document.getElementById("newName").value.trim();
  const rate   = parseInt(document.getElementById("newRate").value) || 4000;
  const otRate = parseInt(document.getElementById("newOtRate").value) || 400;
  const senior = document.getElementById("newSenior").value === "1";
  const color  = document.getElementById("newColor").value;
  if (!name) { alert("Введите имя сотрудника"); return; }
  if (state.employees.find(e=>e.name===name)) { alert("Сотрудник уже существует"); return; }

  const id = uid();
  state.employees.push({id, name, rate, otRate, senior, color});
  // default schedule 5/2 starting Monday
  state.schedules[name] = [1,1,1,1,1,0,0];
  saveState();
  renderAll();
}
function removeEmployee(id) {
  if (!confirm("Удалить сотрудника? Все данные по нему будут удалены.")) return;
  const emp = state.employees.find(e=>e.id===id);
  if (emp) {
    delete state.schedules[emp.name];
    Object.keys(state.timeLog).forEach(k => {
      if (k.startsWith(id+"_")) delete state.timeLog[k];
    });
  }
  state.employees = state.employees.filter(e=>e.id!==id);
  if (state.selectedEmp===id) state.selectedEmp = state.employees[0]?.id||null;
  saveState();
  renderAll();
}

// ── TAB SWITCHING ──────────────────────────────────────────────────────────
function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab===tab));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id===`tab-${tab}`));
  renderActive();
}
function renderActive() {
  switch(state.activeTab) {
    case "schedule":  renderSchedule();  break;
    case "tabel":     renderTabel();     break;
    case "salary":    renderSalary();    break;
    case "employees": renderEmployees(); break;
  }
}
function renderAll() {
  renderSchedule();
  renderTabel();
  renderSalary();
  renderEmployees();
}

// ── MONTH NAV ──────────────────────────────────────────────────────────────
function updateMonthLabel() {
  document.getElementById("monthLabel").textContent =
    `${MONTHS_RU[state.viewMonth]} ${state.viewYear}`;
}

// ── INIT ───────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  // load saved or defaults
  state.employees = JSON.parse(JSON.stringify(DEFAULT_EMPLOYEES));
  loadState();

  state.selectedEmp = state.employees[0]?.id || null;

  // month nav
  updateMonthLabel();
  document.getElementById("prevMonth").onclick = () => {
    if (state.viewMonth===0) { state.viewMonth=11; state.viewYear--; }
    else state.viewMonth--;
    updateMonthLabel();
    renderActive();
  };
  document.getElementById("nextMonth").onclick = () => {
    if (state.viewMonth===11) { state.viewMonth=0; state.viewYear++; }
    else state.viewMonth++;
    updateMonthLabel();
    renderActive();
  };

  // tabs
  document.querySelectorAll(".tab").forEach(btn => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });

  // initial render
  renderSchedule();
});
