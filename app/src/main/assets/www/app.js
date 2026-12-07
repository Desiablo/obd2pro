(() => {
  const hasNative = typeof window.AndroidObd !== "undefined";
  const $ = (id) => document.getElementById(id);

  // --- NAVIGATION (CAR SCANNER TILE NAVIGATION) ---
  const SCREEN_TITLES = {
    home: "Car Scanner",
    dashboard: "Панель приборов",
    sensors: "Все датчики",
    dtc: "Ошибки (DTC)",
    misfire: "Троение и смесь",
    inspect: "Осмотр авто",
    perf: "Замер разгона",
    logs: "Запись данных",
    ecuinfo: "Паспорт авто",
    settings: "Настройки подключения"
  };

  function openScreen(name) {
    document.querySelectorAll(".cs-screen").forEach((s) => s.classList.remove("active"));
    const target = $("screen-" + name);
    if (target) target.classList.add("active");
    $("screenTitle").textContent = SCREEN_TITLES[name] || "Car Scanner";
    $("backHomeBtn").classList.toggle("hidden", name === "home");
    window.scrollTo(0, 0);
  }

  document.querySelectorAll(".cs-tile").forEach((tile) => {
    tile.addEventListener("click", () => openScreen(tile.dataset.target));
  });
  $("backHomeBtn").addEventListener("click", () => openScreen("home"));
  $("settingsBtn").addEventListener("click", () => openScreen("settings"));

  // --- VIN / MODEL DATABASE ---
  const WMI_MAP = {
    "XTA": "Lada / АВТОВАЗ (Россия)",
    "XTT": "УАЗ (Россия)",
    "X96": "ГАЗ (Россия)",
    "XW8": "Volkswagen / Skoda (Калуга, РФ)",
    "Z94": "Hyundai / Kia (Санкт-Петербург, РФ)",
    "XWE": "Kia / Hyundai (Автотор, РФ)",
    "X4X": "BMW (Калининград, РФ)",
    "Z8N": "Nissan (Санкт-Петербург, РФ)",
    "WVW": "Volkswagen (Германия)",
    "WVG": "Volkswagen SUV (Германия)",
    "WAU": "Audi (Германия)",
    "WBA": "BMW (Германия)",
    "WDD": "Mercedes-Benz (Германия)",
    "WDB": "Mercedes-Benz (Германия)",
    "TMB": "Skoda (Чехия)",
    "JTD": "Toyota (Япония)",
    "JTM": "Toyota SUV (Япония)",
    "JN1": "Nissan (Япония)",
    "JMZ": "Mazda (Япония)",
    "KMH": "Hyundai (Южная Корея)",
    "KNA": "Kia (Южная Корея)",
    "VF1": "Renault (Франция)",
    "1FA": "Ford (США)",
    "LVV": "Chery (Китай)",
    "LGW": "Haval / Great Wall (Китай)",
    "L6T": "Geely (Китай)"
  };

  const MODEL_HINTS = [
    { prefix: "XTAGFL11", model: "Lada Vesta / SW Cross 1.8 (ВАЗ-21179, М86)", norms: "ХХ: 780–840 об/мин • MAP: 31–36 кПа • LTFT: ±5%", weak: "ДМРВ/ДК1, катушки зажигания, гофра глушителя, подсос по впуску" },
    { prefix: "XTAGFL13", model: "Lada Vesta 1.6 (ВАЗ-21129, М86)", norms: "ХХ: 780–840 об/мин • MAP: 30–35 кПа • LTFT: ±5%", weak: "Катушки, датчик фаз, клапан абсорбера EVAP" },
    { prefix: "XTAGAB", model: "Lada Granta / Kalina (М74 / М86)", norms: "ХХ: 800–860 об/мин • MAP: 31–37 кПа • LTFT: ±6%", weak: "ДПДЗ/РХХ, ДК1, модуль зажигания" },
    { prefix: "XW8ZZZ5N", model: "VW Tiguan (5N / AD1) TSI", norms: "ХХ: 720–780 об/мин • MAP: 29–35 кПа (атм) • LTFT: ±6%", weak: "Цепь ГРМ (P0016), маслоотделитель (бедная смесь P0171), актуатор турбины (P0299)" },
    { prefix: "XW8ZZZ3C", model: "VW Passat / Skoda Superb TSI", norms: "ХХ: 720–780 об/мин • LTFT: ±6%", weak: "ТНВД, форсунки, цепь ГРМ, байпас турбины" },
    { prefix: "TMB", model: "Skoda Octavia / Rapid / Kodiaq", norms: "ХХ: 720–800 об/мин • LTFT: ±6%", weak: "Клапан фазорегулятора, катушки, герметичность впуска" },
    { prefix: "Z94C", model: "Kia Rio / Hyundai Solaris (G4FC / G4FG 1.6)", norms: "ХХ: 680–750 об/мин • MAP: 29–34 кПа • LTFT: ±5%", weak: "Разрушение катализатора (P0420), датчик коленвала (P0335)" },
    { prefix: "JTD", model: "Toyota Camry / Corolla (DENSO)", norms: "ХХ: 650–720 об/мин • MAF: 2.3–3.1 г/с • LTFT: ±5%", weak: "Загрязнение ДМРВ и дроссельной заслонки, клапан VVT-i" }
  ];

  const YEAR_CODES = {
    "A": 2010, "B": 2011, "C": 2012, "D": 2013, "E": 2014, "F": 2015,
    "G": 2016, "H": 2017, "J": 2018, "K": 2019, "L": 2020, "M": 2021,
    "N": 2022, "P": 2023, "R": 2024, "S": 2025, "T": 2026
  };

  function lookupCarProfile(vin) {
    if (!vin) return null;
    return MODEL_HINTS.find((item) => vin.startsWith(item.prefix)) || null;
  }

  function verifyVinChecksum(vin) {
    if (!vin || vin.length !== 17) return "Не применимо";
    const translit = {
      A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,
      J:1,K:2,L:3,M:4,N:5,P:7,R:9,
      S:2,T:3,U:4,V:5,W:6,X:7,Y:8,Z:9,
      "0":0,"1":1,"2":2,"3":3,"4":4,"5":5,"6":6,"7":7,"8":8,"9":9
    };
    const weights = [8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2];
    let sum = 0;
    for (let i = 0; i < 17; i++) {
      const val = translit[vin[i]];
      if (val === undefined) return "Ошибка символа";
      sum += val * weights[i];
    }
    const rem = sum % 11;
    const expected = rem === 10 ? "X" : String(rem);
    return vin[8] === expected ? `Совпадает (${expected})` : `Не сошлась (ожидалось ${expected}, для РФ/ЕС норма)`;
  }

  // --- DTC DICTIONARY ---
  const DTC_DB = {
    "P0011": "Сдвиг фаз газораспределения впускного распредвала (Банк 1) — слишком ранний угол",
    "P0016": "Несоответствие сигналов ДПКВ и ДПРВ (растяжение цепи ГРМ / метки)",
    "P0101": "Некорректный сигнал датчика массового расхода воздуха (ДМРВ / MAF)",
    "P0102": "Низкий уровень сигнала ДМРВ (MAF)",
    "P0106": "Некорректный сигнал датчика абсолютного давления (ДАД / MAP)",
    "P0113": "Высокий уровень сигнала датчика температуры воздуха на впуске (IAT)",
    "P0118": "Высокий уровень сигнала датчика температуры охлаждающей жидкости (ДТОЖ)",
    "P0128": "Температура охлаждающей жидкости ниже температуры открытия термостата",
    "P0130": "Неисправность цепи первого датчика кислорода (до катализатора)",
    "P0134": "Нет активности первого датчика кислорода (до катализатора)",
    "P0136": "Неисправность цепи второго датчика кислорода (после катализатора)",
    "P0171": "Слишком бедная смесь (Банк 1) — подсос воздуха или низкое давление топлива",
    "P0172": "Слишком богатая смесь (Банк 1) — льют форсунки или врёт ДМРВ",
    "P0201": "Неисправность цепи форсунки цилиндра 1",
    "P0202": "Неисправность цепи форсунки цилиндра 2",
    "P0203": "Неисправность цепи форсунки цилиндра 3",
    "P0204": "Неисправность цепи форсунки цилиндра 4",
    "P0234": "Передув турбины (давление наддува выше нормы)",
    "P0299": "Недодув турбины (утечка наддува, актуатор или байпас)",
    "P0300": "Случайные / множественные пропуски зажигания по цилиндрам",
    "P0301": "Пропуски зажигания в цилиндре 1 (свеча, катушка или компрессия)",
    "P0302": "Пропуски зажигания в цилиндре 2",
    "P0303": "Пропуски зажигания в цилиндре 3",
    "P0304": "Пропуски зажигания в цилиндре 4",
    "P0325": "Неисправность цепи датчика детонации",
    "P0335": "Неисправность датчика положения коленвала (ДПКВ)",
    "P0340": "Неисправность датчика положения распредвала (ДПРВ)",
    "P0420": "Низкая эффективность катализатора (Банк 1)",
    "P0441": "Неверная продувка абсорбера паров топлива (клапан EVAP)",
    "P0500": "Неисправность датчика скорости автомобиля",
    "P0505": "Неисправность регулирования холостого хода / дросселя",
    "P0562": "Низкое напряжение бортовой сети (генератор / АКБ / масса)",
    "P0606": "Внутренняя ошибка процессора ЭБУ",
    "P1304": "Пропуски зажигания в цилиндре 4, опасные для катализатора (ВАЗ М86)",
    "P2135": "Рассогласование датчиков положения дроссельной заслонки",
    "P2187": "Слишком бедная смесь на холостом ходу (Банк 1)",
    "U0100": "Потеря связи по CAN-шине с блоком управления двигателем",
    "U0121": "Потеря связи с блоком ABS/ESP"
  };

  // --- 40+ STANDARD OBD2 PIDS WITH HUMAN-READABLE HINTS ---
  const PIDS = [
    { pid: "0C", name: "Обороты двигателя", hint: "Норма ХХ: 680–850", unit: "об/мин", group: "core", fn: (b) => Math.round((b[0]*256 + b[1])/4) },
    { pid: "0D", name: "Скорость автомобиля", hint: "По датчику ЭБУ", unit: "км/ч", group: "core", fn: (b) => b[0] },
    { pid: "05", name: "Температура охлаждающей жидкости", hint: "Рабочая: 85–98 °C", unit: "°C", group: "core", fn: (b) => b[0] - 40 },
    { pid: "04", name: "Расчётная нагрузка на двигатель", hint: "На ХХ обычно 18–26%", unit: "%", group: "core", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "11", name: "Положение дроссельной заслонки", hint: "На ХХ: 10–16%", unit: "%", group: "core", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "0E", name: "Угол опережения зажигания (УОЗ)", hint: "На ХХ: +5° .. +15°", unit: "°", group: "core", fn: (b) => (b[0]/2 - 64).toFixed(1) },
    { pid: "0B", name: "Давление во впускном коллекторе (MAP)", hint: "Атмо ХХ: 28–38 кПа", unit: "кПа", group: "air", fn: (b) => b[0] },
    { pid: "33", name: "Атмосферное давление (BARO)", hint: "Около 99–102 кПа", unit: "кПа", group: "air", fn: (b) => b[0] },
    { pid: "10", name: "Массовый расход воздуха (MAF)", hint: "Норма ХХ: 2.0–3.2 г/с", unit: "г/с", group: "air", fn: (b) => ((b[0]*256 + b[1])/100).toFixed(2) },
    { pid: "0F", name: "Температура воздуха на впуске", hint: "Зависит от подкапотки", unit: "°C", group: "air", fn: (b) => b[0] - 40 },
    { pid: "46", name: "Температура наружного воздуха", hint: "Датчик бампера", unit: "°C", group: "air", fn: (b) => b[0] - 40 },
    { pid: "06", name: "Краткосрочная коррекция топлива (STFT)", hint: "Норма: -8% .. +8%", unit: "%", group: "fuel", fn: (b) => ((b[0]-128)*100/128).toFixed(1) },
    { pid: "07", name: "Долгосрочная коррекция топлива (LTFT)", hint: "Норма: -8% .. +8%", unit: "%", group: "fuel", fn: (b) => ((b[0]-128)*100/128).toFixed(1) },
    { pid: "08", name: "Краткосрочная коррекция Банк 2", hint: "Для V6 / V8 моторов", unit: "%", group: "fuel", fn: (b) => ((b[0]-128)*100/128).toFixed(1) },
    { pid: "09", name: "Долгосрочная коррекция Банк 2", hint: "Для V6 / V8 моторов", unit: "%", group: "fuel", fn: (b) => ((b[0]-128)*100/128).toFixed(1) },
    { pid: "44", name: "Коэффициент избытка воздуха (Lambda)", hint: "Идеал стехиометрии: 1.00", unit: "λ", group: "fuel", fn: (b) => ((b[0]*256 + b[1])*2/65536).toFixed(3) },
    { pid: "0A", name: "Давление топлива", hint: "Распределённый впрыск", unit: "кПа", group: "fuel", fn: (b) => b[0]*3 },
    { pid: "22", name: "Давление в топливной рампе (отн.)", hint: "Относительно коллектора", unit: "кПа", group: "fuel", fn: (b) => ((b[0]*256 + b[1])*0.079).toFixed(0) },
    { pid: "23", name: "Давление в рампе (прямой впрыск GDI)", hint: "ТНВД: 3000–15000 кПа", unit: "кПа", group: "fuel", fn: (b) => (b[0]*256 + b[1])*10 },
    { pid: "2F", name: "Уровень топлива в баке", hint: "По датчику уровня", unit: "%", group: "fuel", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "5E", name: "Расход топлива по ЭБУ", hint: "Прямой расчёт форсунок", unit: "л/ч", group: "fuel", fn: (b) => ((b[0]*256 + b[1])/20).toFixed(2) },
    { pid: "14", name: "Датчик кислорода 1 (до катализатора)", hint: "Пульсация 0.1–0.9 В", unit: "В", group: "fuel", fn: (b) => (b[0]/200).toFixed(2) },
    { pid: "15", name: "Датчик кислорода 2 (после катализатора)", hint: "Ровно ~0.6–0.8 В", unit: "В", group: "fuel", fn: (b) => (b[0]/200).toFixed(2) },
    { pid: "42", name: "Напряжение бортовой сети (ЭБУ)", hint: "Норма зарядки: 13.6–14.6 В", unit: "В", group: "core", fn: (b) => ((b[0]*256 + b[1])/1000).toFixed(2) },
    { pid: "43", name: "Абсолютная нагрузка двигателя", hint: "Наполнение цилиндров", unit: "%", group: "core", fn: (b) => Math.round((b[0]*256 + b[1])*100/255) },
    { pid: "45", name: "Относительное положение дросселя", hint: "От упора закрытия", unit: "%", group: "core", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "47", name: "Положение дросселя B", hint: "Второй канал датчика", unit: "%", group: "core", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "49", name: "Положение педали газа (канал D)", hint: "Отпущена: ~14–16%", unit: "%", group: "core", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "4A", name: "Положение педали газа (канал E)", hint: "Контрольный канал", unit: "%", group: "core", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "4C", name: "Команда привода дросселя", hint: "Заданный угол ЭБУ", unit: "%", group: "core", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "2C", name: "Заданное открытие клапана EGR", hint: "Рециркуляция газов", unit: "%", group: "air", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "2D", name: "Ошибка клапана EGR", hint: "Норма около 0%", unit: "%", group: "air", fn: (b) => ((b[0]-128)*100/128).toFixed(1) },
    { pid: "2E", name: "Продувка клапана абсорбера (EVAP)", hint: "Вентиляция бака", unit: "%", group: "fuel", fn: (b) => Math.round(b[0]*100/255) },
    { pid: "3C", name: "Температура катализатора (датчик 1)", hint: "Рабочая: 350–750 °C", unit: "°C", group: "air", fn: (b) => ((b[0]*256 + b[1])/10 - 40).toFixed(0) },
    { pid: "3E", name: "Температура катализатора (датчик 2)", hint: "Выход катализатора", unit: "°C", group: "air", fn: (b) => ((b[0]*256 + b[1])/10 - 40).toFixed(0) },
    { pid: "5C", name: "Температура моторного масла", hint: "Если есть датчик в картере", unit: "°C", group: "core", fn: (b) => b[0] - 40 },
    { pid: "1F", name: "Время работы после запуска мотора", hint: "С момента пуска", unit: "сек", group: "core", fn: (b) => b[0]*256 + b[1] },
    { pid: "21", name: "Пробег с горящим Check Engine", hint: "0 км, если лампа не горит", unit: "км", group: "core", fn: (b) => b[0]*256 + b[1] },
    { pid: "30", name: "Прогревов мотора после сброса ошибок", hint: "Менее 5 = недавно сбрасывали", unit: "раз", group: "core", fn: (b) => b[0] },
    { pid: "31", name: "Пробег после сброса ошибок", hint: "Менее 100 км = свежий сброс", unit: "км", group: "core", fn: (b) => b[0]*256 + b[1] },
    { pid: "4D", name: "Время работы мотора с Check Engine", hint: "В минутах", unit: "мин", group: "core", fn: (b) => b[0]*256 + b[1] },
    { pid: "4E", name: "Время после сброса ошибок", hint: "В минутах", unit: "мин", group: "core", fn: (b) => b[0]*256 + b[1] }
  ];

  // --- SIMULATOR PROFILES ---
  const SIM_PROFILES = {
    vesta: {
      vin: "XTAGFL110LY418920",
      make: "Lada Vesta SW Cross 1.8",
      proto: "ISO 15765-4 (CAN 11/500)",
      volt: "14.1 V",
      calid: "I785VAA1_M86",
      cvn: "8A4F19C2",
      ecus: "7E8 (Двигатель М86)",
      baseRpm: 820, coolant: 90, map: 34, baro: 100, maf: 2.9, stft: 1.6, ltft: 2.3,
      dtcs03: ["P1304"], dtcs07: ["P0134"], dtcs0A: [],
      cylMisfires: [0, 0, 1, 14],
      kmSinceClear: 1420, warmups: 48
    },
    tiguan: {
      vin: "XW8ZZZ5NZKG204511",
      make: "Volkswagen Tiguan 2.0 TSI",
      proto: "ISO 15765-4 (CAN 11/500)",
      volt: "14.3 V",
      calid: "06K906071BH_9971",
      cvn: "D19E402B",
      ecus: "7E8 (Двигатель), 7E9 (КПП DSG DQ500)",
      baseRpm: 760, coolant: 94, map: 112, baro: 100, maf: 3.8, stft: -0.8, ltft: 1.5,
      dtcs03: ["P0420"], dtcs07: [], dtcs0A: ["P0420"],
      cylMisfires: [0, 0, 0, 0],
      kmSinceClear: 4850, warmups: 112
    },
    camry: {
      vin: "JTDTN923403198442",
      make: "Toyota Camry 2.5",
      proto: "ISO 15765-4 (CAN 11/500)",
      volt: "13.9 V",
      calid: "89663-06M41",
      cvn: "44B0189F",
      ecus: "7E8 (ECM), 7E9 (TCM АКПП)",
      baseRpm: 680, coolant: 88, map: 31, baro: 101, maf: 2.6, stft: 0.0, ltft: -1.6,
      dtcs03: [], dtcs07: [], dtcs0A: [],
      cylMisfires: [0, 0, 0, 0],
      kmSinceClear: 9200, warmups: 210
    },
    rio: {
      vin: "Z94C241BBMR287410",
      make: "Kia Rio 1.6",
      proto: "ISO 15765-4 (CAN 11/500)",
      volt: "14.0 V",
      calid: "GCQBRF46CQS02C00",
      cvn: "7F219A04",
      ecus: "7E8 (Двигатель), 7E9 (АКПП)",
      baseRpm: 740, coolant: 91, map: 33, baro: 100, maf: 2.5, stft: 4.7, ltft: 7.8,
      dtcs03: [], dtcs07: ["P0171"], dtcs0A: [],
      cylMisfires: [0, 2, 0, 0],
      kmSinceClear: 28, warmups: 2
    }
  };

  // --- STATE ---
  let connected = false;
  let simMode = false;
  let simTick = 0;
  let pollTimer = null;
  let lastPollTime = 0;
  let lastBeepTime = 0;
  let lastInspectionReport = "";
  let activeSensorGroup = "all";
  const rpmHistory = [];
  const latestValues = {};
  const telemetryLog = [];
  let customPids = JSON.parse(localStorage.getItem("autopulse_custom_pids") || "[]");
  let snapBefore = null;
  let snapAfter = null;

  let tripDistKm = 0;
  let tripFuelL = 0;
  let accelState = "idle";
  let accelStartMs = 0;
  let t60 = null, t100 = null, t60_100 = null, t402 = null;
  let start60_100Ms = null;
  let distRunMeters = 0;
  let lastAccelStepMs = 0;

  function log(msg) {
    const el = $("consoleLog");
    el.textContent += "\n> " + msg;
    el.scrollTop = el.scrollHeight;
  }

  function setStatus(elmOk, ecuOk, elmText, ecuText) {
    $("elmDot").className = "cs-dot " + (elmOk ? "on" : "off");
    $("ecuDot").className = "cs-dot " + (ecuOk ? "on" : "off");
    $("elmStatusText").textContent = elmText;
    $("ecuStatusText").textContent = ecuText;
  }

  // Build Car Scanner Sensor List Rows
  function buildSensorList() {
    const box = $("sensorListRows");
    box.innerHTML = "";
    PIDS.forEach((p) => {
      const row = document.createElement("div");
      row.className = "cs-sensor-row";
      row.id = "row_pid_" + p.pid;
      row.dataset.group = p.group;
      row.dataset.search = (p.name + " " + p.hint + " " + p.pid).toLowerCase();
      row.innerHTML = `
        <div>
          <div class="cs-s-name">${p.name}</div>
          <div class="cs-s-sub">${p.hint} • PID ${p.pid}</div>
        </div>
        <div class="cs-s-val" id="val_pid_${p.pid}">— <small style="font-size:11px;color:#90a4ae;">${p.unit}</small></div>
      `;
      box.appendChild(row);
    });
    filterSensors();
  }

  function filterSensors() {
    const q = ($("sensorSearchInput").value || "").trim().toLowerCase();
    document.querySelectorAll("#sensorListRows .cs-sensor-row").forEach((row) => {
      const matchGrp = activeSensorGroup === "all" || row.dataset.group === activeSensorGroup;
      const matchText = !q || row.dataset.search.includes(q);
      row.classList.toggle("hidden", !(matchGrp && matchText));
    });
  }

  document.querySelectorAll(".cs-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".cs-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      activeSensorGroup = chip.dataset.grp;
      filterSensors();
    });
  });
  $("sensorSearchInput").addEventListener("input", filterSensors);

  // Dictionary search
  function renderDictionary(query = "") {
    const q = query.trim().toUpperCase();
    const box = $("dtcDictList");
    box.innerHTML = "";
    Object.entries(DTC_DB)
      .filter(([code, desc]) => !q || code.includes(q) || desc.toUpperCase().includes(q))
      .slice(0, 15)
      .forEach(([code, desc]) => {
        const div = document.createElement("div");
        div.className = "dtc-item";
        div.innerHTML = `<div class="dtc-code">${code}</div><div class="dtc-desc">${desc}</div>`;
        box.appendChild(div);
      });
  }
  $("dtcSearchInput").addEventListener("input", (e) => renderDictionary(e.target.value));

  // Garage
  function saveToGarage(car) {
    if (!car.vin || car.vin.startsWith("Не отда")) return;
    let garage = JSON.parse(localStorage.getItem("autopulse_garage") || "[]");
    garage = garage.filter((x) => x.vin !== car.vin);
    garage.unshift({ ...car, date: new Date().toLocaleDateString("ru-RU") });
    localStorage.setItem("autopulse_garage", JSON.stringify(garage.slice(0, 10)));
    renderGarage();
  }

  function renderGarage() {
    const garage = JSON.parse(localStorage.getItem("autopulse_garage") || "[]");
    const box = $("garageList");
    if (!garage.length) return;
    box.innerHTML = garage.map((c) =>
      `<div class="garage-item"><strong>${c.make}</strong> ${c.year ? "(" + c.year + ")" : ""}<br><span class="cs-hint-text">VIN: ${c.vin} • ${c.date}</span></div>`
    ).join("");
  }

  // Mode selector & quick labels on Home
  function updateModeUI() {
    const mode = $("modeSelect").value;
    $("deviceBox").classList.toggle("hidden", !["bt", "ble", "usb"].includes(mode));
    $("wifiBox").classList.toggle("hidden", mode !== "wifi");
    $("usbBox").classList.toggle("hidden", mode !== "usb");

    const profText = $("simProfile").options[$("simProfile").selectedIndex].text;
    $("quickProfileLabel").textContent = profText;
    const modeNames = {
      sim: "Демо-режим (без адаптера)",
      bt: "Подключение через Bluetooth ELM327",
      ble: "Подключение через Bluetooth 4.0 LE",
      wifi: "Подключение через Wi-Fi ELM327",
      usb: "Подключение через USB OTG кабель"
    };
    $("quickConnModeLabel").textContent = modeNames[mode] || "";
    if (["bt", "ble", "usb"].includes(mode)) refreshDeviceList();
  }

  function refreshDeviceList() {
    const mode = $("modeSelect").value;
    const sel = $("deviceSelect");
    sel.innerHTML = "";
    if (!hasNative) {
      sel.innerHTML = `<option value="">Доступно в Android APK</option>`;
      return;
    }
    let list = [];
    try {
      if (mode === "bt") list = JSON.parse(window.AndroidObd.getPairedDevices());
      if (mode === "ble") list = JSON.parse(window.AndroidObd.scanBleDevices());
      if (mode === "usb") list = JSON.parse(window.AndroidObd.getUsbDevices());
    } catch (e) {
      log("Ошибка чтения устройств: " + e.message);
    }
    if (!list.length) {
      sel.innerHTML = `<option value="">Адаптеры не найдены (нажмите Найти)</option>`;
      return;
    }
    list.forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d.address || d.deviceId;
      opt.textContent = d.name + (d.address ? ` (${d.address})` : "");
      sel.appendChild(opt);
    });
  }

  $("modeSelect").addEventListener("change", updateModeUI);
  $("simProfile").addEventListener("change", updateModeUI);
  $("refreshDevicesBtn").addEventListener("click", () => {
    refreshDeviceList();
    if ($("modeSelect").value === "ble") setTimeout(refreshDeviceList, 2500);
  });

  // Resilient OBD command sender
  async function sendObd(cmd, timeout = 2000, retries = 1) {
    if (simMode) return simulateCommand(cmd);
    if (!hasNative) throw new Error("Нативный мост AndroidObd недоступен");

    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const raw = window.AndroidObd.sendCommand(cmd, timeout);
      const parsed = JSON.parse(raw);
      if (parsed.ok) {
        if (parsed.latencyMs !== undefined) {
          $("pingBadge").textContent = `Отклик: ${parsed.latencyMs} мс`;
        }
        const out = parsed.data || "";
        if (out && !out.includes("?")) return out;
      } else {
        lastErr = new Error(parsed.error || "Ошибка ELM327");
      }
      if (attempt < retries) {
        window.AndroidObd.flushBuffer();
      }
    }
    if (lastErr) throw lastErr;
    return "";
  }

  function simulateCommand(cmd) {
    const p = SIM_PROFILES[$("simProfile").value];
    const c = cmd.trim().toUpperCase();
    simTick += 1;
    const accelerating = accelState === "running";
    const rpm = accelerating
      ? Math.min(6400, 2200 + simTick * 240)
      : p.baseRpm + Math.round(Math.sin(simTick * 0.35) * 55);
    const speed = accelerating ? Math.min(115, Math.round(simTick * 6.2)) : 0;

    if (c === "ATZ") return "ELM327 v1.5";
    if (c === "ATRV") return p.volt;
    if (c === "ATDP") return p.proto;
    if (c === "0902") {
      const hex = Array.from(p.vin).map((ch) => ch.charCodeAt(0).toString(16).padStart(2, "0")).join(" ");
      return "7E8 10 14 49 02 01 " + hex;
    }
    if (c === "0904") {
      const hex = Array.from(p.calid).map((ch) => ch.charCodeAt(0).toString(16).padStart(2, "0")).join(" ");
      return "49 04 01 " + hex;
    }
    if (c === "0906") return "49 06 01 " + p.cvn.match(/.{2}/g).join(" ");
    if (c === "0100") return "7E8 06 41 00 BE 3F A8 13\n7E9 06 41 00 80 00 00 01";
    if (c === "010C") {
      const v = rpm * 4;
      return `41 0C ${((v >> 8) & 255).toString(16).padStart(2, "0")} ${(v & 255).toString(16).padStart(2, "0")}`;
    }
    if (c === "010D") return `41 0D ${speed.toString(16).padStart(2, "0")}`;
    if (c === "0105") return `41 05 ${(p.coolant + 40).toString(16).padStart(2, "0")}`;
    if (c === "0104") return `41 04 ${(accelerating ? 215 : 54).toString(16).padStart(2, "0")}`;
    if (c === "0111") return `41 11 ${(accelerating ? 220 : 36).toString(16).padStart(2, "0")}`;
    if (c === "010E") return "41 0E 96";
    if (c === "010B") return `41 0B ${(accelerating ? Math.min(210, p.map + 65) : p.map).toString(16).padStart(2, "0")}`;
    if (c === "0133") return `41 33 ${p.baro.toString(16).padStart(2, "0")}`;
    if (c === "0110") {
      const m = Math.round((accelerating ? 42.5 : p.maf) * 100);
      return `41 10 ${((m >> 8) & 255).toString(16).padStart(2, "0")} ${(m & 255).toString(16).padStart(2, "0")}`;
    }
    if (c === "010F") return "41 0F 43";
    if (c === "0146") return "41 46 3A";
    if (c === "0106") return `41 06 ${Math.round((p.stft / 100 + 1) * 128).toString(16).padStart(2, "0")}`;
    if (c === "0107") return `41 07 ${Math.round((p.ltft / 100 + 1) * 128).toString(16).padStart(2, "0")}`;
    if (c === "0144") return "41 44 80 00";
    if (c === "0114") return `41 14 ${(simTick % 2 === 0 ? 0x24 : 0x9C).toString(16).padStart(2, "0")} 80`;
    if (c === "0115") return "41 15 8E 80";
    if (c === "0142") return "41 42 37 14";
    if (c === "0130") return `41 30 ${p.warmups.toString(16).padStart(2, "0")}`;
    if (c === "0131") {
      const km = p.kmSinceClear;
      return `41 31 ${((km >> 8) & 255).toString(16).padStart(2, "0")} ${(km & 255).toString(16).padStart(2, "0")}`;
    }
    if (c === "0101") {
      const cnt = p.dtcs03.length;
      const mil = cnt > 0 ? 0x80 : 0x00;
      const readinessByte = p.kmSinceClear < 50 ? 0x1F : 0x00;
      return `41 01 ${(mil | cnt).toString(16).padStart(2, "0")} 07 65 ${readinessByte.toString(16).padStart(2, "0")}`;
    }
    if (c === "020C00") return "42 0C 00 22 60";
    if (c === "020500") return "42 05 00 84";
    if (c === "020D00") return "42 0D 00 3C";
    if (c === "020400") return "42 04 00 78";
    if (c === "06A2") return `46 A2 0B 00 ${p.cylMisfires[0].toString(16).padStart(2, "0")} 00 00 00 20`;
    if (c === "06A3") return `46 A3 0B 00 ${p.cylMisfires[1].toString(16).padStart(2, "0")} 00 00 00 20`;
    if (c === "06A4") return `46 A4 0B 00 ${p.cylMisfires[2].toString(16).padStart(2, "0")} 00 00 00 20`;
    if (c === "06A5") return `46 A5 0B 00 ${p.cylMisfires[3].toString(16).padStart(2, "0")} 00 00 00 20`;
    if (c === "03") return p.dtcs03.length ? "43 " + p.dtcs03.map(encodeDtcHex).join(" ") : "43 00";
    if (c === "07") return p.dtcs07.length ? "47 " + p.dtcs07.map(encodeDtcHex).join(" ") : "47 00";
    if (c === "0A") return p.dtcs0A.length ? "4A " + p.dtcs0A.map(encodeDtcHex).join(" ") : "4A 00";
    if (c === "04") {
      p.dtcs03 = [];
      p.dtcs07 = [];
      p.cylMisfires = [0, 0, 0, 0];
      p.kmSinceClear = 0;
      p.warmups = 0;
      return "44";
    }
    if (c.startsWith("22")) return "62 " + c.substring(2, 6) + " 6E";
    return "OK";
  }

  function encodeDtcHex(code) {
    const firstMap = { P: 0, C: 1, B: 2, U: 3 };
    const b1 = (firstMap[code[0]] << 6) | (parseInt(code[1], 16) << 4) | parseInt(code[2], 16);
    const b2 = (parseInt(code[3], 16) << 4) | parseInt(code[4], 16);
    return b1.toString(16).padStart(2, "0") + " " + b2.toString(16).padStart(2, "0");
  }

  function decodeVin(raw) {
    const tokens = raw.replace(/:/g, " ").split(/\s+/).filter((t) => /^[0-9A-Fa-f]{2}$/.test(t));
    const chars = [];
    for (let i = 0; i < tokens.length; i++) {
      const b = parseInt(tokens[i], 16);
      if (b >= 48 && b <= 90) chars.push(String.fromCharCode(b));
    }
    const m = chars.join("").match(/[A-HJ-NPR-Z0-9]{17}/);
    return m ? m[0] : "";
  }

  function decodeAsciiPayload(raw, modeByte) {
    const bytes = raw.replace(/:/g, " ").split(/\s+/)
      .filter((t) => /^[0-9A-Fa-f]{2}$/.test(t))
      .map((t) => parseInt(t, 16));
    const idx = bytes.indexOf(modeByte);
    if (idx < 0) return "";
    const chars = [];
    for (let i = idx + 2; i < bytes.length; i++) {
      const b = bytes[i];
      if (b >= 32 && b <= 126) chars.push(String.fromCharCode(b));
    }
    return chars.join("").trim();
  }

  function decodeDtcBytes(b1, b2) {
    const prefixes = ["P", "C", "B", "U"];
    const p = prefixes[(b1 >> 6) & 0x03];
    const d1 = (b1 >> 4) & 0x03;
    const d2 = b1 & 0x0F;
    const d3 = (b2 >> 4) & 0x0F;
    const d4 = b2 & 0x0F;
    const code = `${p}${d1}${d2.toString(16).toUpperCase()}${d3.toString(16).toUpperCase()}${d4.toString(16).toUpperCase()}`;
    return code === "P0000" ? null : code;
  }

  function parseDtcList(raw, headerByte) {
    const bytes = raw.replace(/:/g, " ").split(/\s+/)
      .filter((t) => /^[0-9A-Fa-f]{2}$/.test(t))
      .map((t) => parseInt(t, 16));
    const idx = bytes.indexOf(headerByte);
    if (idx < 0) return [];
    const out = [];
    for (let i = idx + 1; i + 1 < bytes.length; i += 2) {
      const code = decodeDtcBytes(bytes[i], bytes[i + 1]);
      if (code && !out.includes(code)) out.push(code);
    }
    return out;
  }

  function parsePidBytes(raw, pidHex, modeByte = 0x41) {
    const tokens = raw.replace(/:/g, " ").split(/\s+/)
      .filter((t) => /^[0-9A-Fa-f]{2}$/.test(t))
      .map((t) => parseInt(t, 16));
    const targetPid = parseInt(pidHex, 16);
    for (let i = 0; i + 1 < tokens.length; i++) {
      if (tokens[i] === modeByte && tokens[i + 1] === targetPid) {
        return tokens.slice(i + 2);
      }
    }
    return null;
  }

  // --- AUTO IDENTIFICATION ---
  async function identifyVehicle(protoCode = "0") {
    log("Инициализация ELM327...");
    const ver = await sendObd("ATZ", 2500);
    setStatus(true, false, ver || "ELM327 OK", "Поиск ЭБУ...");
    await sendObd("ATE0", 1000);
    await sendObd("ATL0", 1000);
    await sendObd("ATH1", 1000);
    await sendObd("ATSP" + protoCode, 1000);

    const volt = await sendObd("ATRV", 1500);
    const raw0100 = await sendObd("0100", 3500);
    const proto = await sendObd("ATDP", 1500);
    $("protoVal").textContent = `${proto || "Авто"} • ${volt || "—"}`;
    setStatus(true, true, "Подключено", proto || "CAN / OBD-II");

    const ecuMatches = Array.from(new Set(raw0100.match(/7E[8-F]/gi) || []));
    const ecuNames = ecuMatches.map((id) => {
      if (id.toUpperCase() === "7E8") return "7E8 (Двигатель)";
      if (id.toUpperCase() === "7E9") return "7E9 (Трансмиссия)";
      return id.toUpperCase();
    });
    $("ecuVal").textContent = ecuNames.length ? ecuNames.join(", ") : "Стандартный ЭБУ";

    await sendObd("ATH0", 1000);

    const rawVin = await sendObd("0902", 3500);
    const vin = decodeVin(rawVin);

    const rawCalid = await sendObd("0904", 2500);
    const calid = decodeAsciiPayload(rawCalid, 0x49);
    const rawCvn = await sendObd("0906", 2500);
    const cvnBytes = parsePidBytes(rawCvn, "06", 0x49);
    const cvn = cvnBytes && cvnBytes.length >= 4
      ? cvnBytes.slice(1, 5).map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join("")
      : "";
    $("calidVal").textContent = `${calid || "—"} / ${cvn || "—"}`;

    if (simMode) {
      const prof = SIM_PROFILES[$("simProfile").value];
      const hint = lookupCarProfile(prof.vin);
      $("vinVal").textContent = prof.vin;
      $("vinCheckVal").textContent = verifyVinChecksum(prof.vin);
      $("makeVal").textContent = prof.make;
      $("modelVal").textContent = hint ? hint.model : prof.make;
      $("refNormVal").textContent = hint ? hint.norms : "ХХ: 700–850 об/мин • LTFT: ±6%";
      $("weakSpotsVal").textContent = hint ? hint.weak : "Стандартная диагностика";
      $("calidVal").textContent = `${prof.calid} / ${prof.cvn}`;
      $("ecuVal").textContent = prof.ecus;
      $("carBadge").textContent = `${prof.make} • ${prof.vin}`;
      saveToGarage({ vin: prof.vin, make: prof.make, year: YEAR_CODES[prof.vin[9]] || "" });
      return;
    }

    if (vin) {
      const wmi = vin.substring(0, 3);
      const make = WMI_MAP[wmi] || `Производитель WMI: ${wmi}`;
      const year = YEAR_CODES[vin[9]] || "";
      const hint = lookupCarProfile(vin);
      $("vinVal").textContent = vin;
      $("vinCheckVal").textContent = verifyVinChecksum(vin);
      $("makeVal").textContent = `${make} ${year ? "(" + year + ")" : ""}`;
      $("modelVal").textContent = hint ? hint.model : `VDS: ${vin.substring(3, 9)}`;
      $("refNormVal").textContent = hint ? hint.norms : "ХХ: 680–850 об/мин • MAP: 28–38 кПа • LTFT: ±7%";
      $("weakSpotsVal").textContent = hint ? hint.weak : "Нажмите «Уточнить по VIN»";
      $("carBadge").textContent = `${hint ? hint.model.split("(")[0].trim() : make} • ${vin}`;
      saveToGarage({ vin, make, year });
    } else {
      $("vinVal").textContent = "Не отдаётся ЭБУ";
      $("vinCheckVal").textContent = "—";
      $("makeVal").textContent = "Стандарт OBD-II / EOBD";
      $("modelVal").textContent = proto || "—";
      $("refNormVal").textContent = "ХХ: 680–850 об/мин • LTFT: ±7%";
      $("weakSpotsVal").textContent = "—";
      $("carBadge").textContent = `Подключено • ${proto || "OBD-II"}`;
    }
  }

  // Connect / Disconnect
  $("mainConnectBtn").addEventListener("click", async () => {
    const mode = $("modeSelect").value;
    try {
      $("mainConnectBtn").disabled = true;
      $("mainConnectBtn").textContent = "Подключение...";
      if (mode === "sim") {
        simMode = true;
        simTick = 0;
        connected = true;
      } else {
        simMode = false;
        if (!hasNative) throw new Error("Запустите собранный APK на смартфоне Android");
        const target = mode === "wifi" ? $("wifiAddr").value.trim() : $("deviceSelect").value;
        if (!target) {
          openScreen("settings");
          throw new Error("Выберите адаптер в настройках подключения");
        }
        const extra = mode === "usb" ? $("usbBaud").value : "";
        const res = JSON.parse(window.AndroidObd.connect(mode, target, extra));
        if (!res.ok) throw new Error(res.error || "Не удалось подключиться");
        connected = true;
      }
      $("mainConnectBtn").classList.add("hidden");
      $("mainDisconnectBtn").classList.remove("hidden");
      await identifyVehicle($("protocolSelect").value);
      startPolling();
    } catch (e) {
      connected = false;
      setStatus(false, false, "Ошибка", "Нет связи");
      log("ОШИБКА: " + e.message);
      alert(e.message);
    } finally {
      $("mainConnectBtn").disabled = false;
      $("mainConnectBtn").textContent = "Подключить";
    }
  });

  $("mainDisconnectBtn").addEventListener("click", () => {
    stopPolling();
    if (hasNative && !simMode) window.AndroidObd.disconnect();
    connected = false;
    simMode = false;
    setStatus(false, false, "Отключено", "Нет связи");
    $("mainDisconnectBtn").classList.add("hidden");
    $("mainConnectBtn").classList.remove("hidden");
    $("alertBanner").classList.add("hidden");
  });

  // Settings ELM buttons
  $("reinitElmBtn").addEventListener("click", async () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    try {
      await identifyVehicle($("protocolSelect").value);
      alert("Адаптер перезапущен.");
    } catch (e) {
      alert("Ошибка: " + e.message);
    }
  });

  $("applyProtoBtn").addEventListener("click", async () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    try {
      await identifyVehicle($("protocolSelect").value);
    } catch (e) {
      alert("Не удалось применить протокол: " + e.message);
    }
  });

  $("pingElmBtn").addEventListener("click", async () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    const t0 = performance.now();
    await sendObd("0100", 1500);
    const ms = Math.round(performance.now() - t0);
    $("pingBadge").textContent = `Отклик: ${ms} мс`;
    alert(`Скорость ответа адаптера и ЭБУ: ${ms} мс`);
  });

  $("vpicBtn").addEventListener("click", async () => {
    const vin = $("vinVal").textContent.trim();
    if (!vin || vin.length !== 17) return alert("Сначала подключитесь к авто и считайте VIN");
    try {
      $("vpicBtn").disabled = true;
      const resp = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${vin}?format=json`);
      const data = await resp.json();
      const item = data?.Results?.[0];
      if (item && item.Make) {
        $("makeVal").textContent = `${item.Make} ${item.ModelYear || ""}`;
        $("modelVal").textContent = `${item.Model || ""} ${item.DisplacementL ? item.DisplacementL + "L" : ""} ${item.FuelTypePrimary || ""}`.trim();
        $("carBadge").textContent = `${item.Make} ${item.Model || ""} • ${vin}`;
      } else {
        alert("В базе NHTSA vPIC нет записи для этого VIN (обычно для авто сборки РФ/ЕС).");
      }
    } catch (e) {
      alert("Ошибка запроса: " + e.message);
    } finally {
      $("vpicBtn").disabled = false;
    }
  });

  $("atSendBtn").addEventListener("click", async () => {
    const cmd = $("atInput").value.trim();
    if (!cmd) return;
    if (!connected) return alert("Сначала нажмите «Подключить»");
    try {
      log("TX: " + cmd);
      const out = await sendObd(cmd, 2500);
      log("RX: " + (out || "<пусто>"));
    } catch (e) {
      log("ERR: " + e.message);
    }
  });

  // --- ALERTS ---
  function checkAlerts() {
    const maxCool = Number($("thrCoolant").value) || 103;
    const minVolt = Number($("thrVolt").value) || 13.2;
    const maxTrim = Number($("thrTrim").value) || 14;
    const maxRpm = Number($("thrRpm").value) || 6200;

    const warnings = [];
    const cool = latestValues["05"];
    const volt = latestValues["42"];
    const stft = latestValues["06"];
    const ltft = latestValues["07"];
    const rpm = latestValues["0C"];

    if (cool !== undefined && cool >= maxCool) warnings.push(`Перегрев двигателя: ${cool}°C!`);
    if (volt !== undefined && volt > 5 && volt <= minVolt) warnings.push(`Низкий заряд АКБ: ${volt} В!`);
    if (stft !== undefined && Math.abs(stft) >= maxTrim) warnings.push(`Сильная коррекция смеси STFT: ${stft}%!`);
    if (ltft !== undefined && Math.abs(ltft) >= maxTrim) warnings.push(`Сильная коррекция смеси LTFT: ${ltft}%!`);
    if (rpm !== undefined && rpm >= maxRpm) warnings.push(`Высокие обороты: ${rpm}!`);

    const banner = $("alertBanner");
    if (warnings.length) {
      banner.textContent = "ВНИМАНИЕ: " + warnings.join(" • ");
      banner.classList.remove("hidden");
      const now = Date.now();
      if ($("alertSoundToggle").checked && hasNative && now - lastBeepTime > 5000) {
        lastBeepTime = now;
        window.AndroidObd.playAlertBeep();
      }
    } else {
      banner.classList.add("hidden");
    }
  }

  // --- GAUGES UPDATE (CAR SCANNER ARCS) ---
  function setArc(id, value, min, max) {
    const el = $(id);
    if (!el) return;
    const clamped = Math.max(min, Math.min(max, value));
    const ratio = (clamped - min) / (max - min);
    const offset = 201 * (1 - ratio);
    el.style.strokeDashoffset = offset.toFixed(1);
  }

  function updateGauges(rpm, speed, coolant, boost, volt) {
    $("gRpm").textContent = rpm;
    setArc("arcRpm", rpm, 0, 7000);

    $("gSpeed").textContent = speed;
    setArc("arcSpeed", speed, 0, 220);

    if (coolant !== undefined) {
      $("gCoolant").textContent = coolant;
      setArc("arcCoolant", coolant, 20, 120);
    }

    $("gBoost").textContent = boost.toFixed(2);
    setArc("arcBoost", boost, -0.8, 1.5);

    if (volt !== undefined) {
      $("gVolt").textContent = volt + " В";
    }
  }

  // --- MISFIRE & MIXTURE DASHBOARD ---
  function updateMisfireDashboard() {
    const rpm = latestValues["0C"];
    const volt = latestValues["42"];
    const stft = latestValues["06"];
    const ltft = latestValues["07"];
    const map = latestValues["0B"];
    const maf = latestValues["10"];
    const o2b1 = latestValues["14"];
    const o2b2 = latestValues["15"];

    if (rpm !== undefined) $("mfRpm").textContent = rpm + " об/мин";
    if (volt !== undefined) $("mfVolt").textContent = volt + " В";
    if (stft !== undefined) {
      $("mfStft").textContent = stft + "%";
      $("mfCardStft").className = "cs-sensor-row " + (Math.abs(stft) > 10 ? "bad" : Math.abs(stft) > 6 ? "warn" : "");
    }
    if (ltft !== undefined) {
      $("mfLtft").textContent = ltft + "%";
      $("mfCardLtft").className = "cs-sensor-row " + (Math.abs(ltft) > 10 ? "bad" : Math.abs(ltft) > 6 ? "warn" : "");
    }
    if (map !== undefined) $("mfMap").textContent = map + " кПа";
    if (maf !== undefined) $("mfMaf").textContent = maf + " г/с";
    if (o2b1 !== undefined) $("mfO2B1").textContent = o2b1 + " В";
    if (o2b2 !== undefined) $("mfO2B2").textContent = o2b2 + " В";

    const vBox = $("mixtureVerdict");
    if (ltft !== undefined || stft !== undefined) {
      const sumTrim = (Number(stft) || 0) + (Number(ltft) || 0);
      if (sumTrim > 12) {
        vBox.className = "cs-verdict warn mt";
        vBox.textContent = `Смесь бедная (коррекция +${sumTrim.toFixed(1)}%). Чаще всего это подсос воздуха во впускном тракте, слабое давление бензонасоса или забитые форсунки.`;
      } else if (sumTrim < -12) {
        vBox.className = "cs-verdict warn mt";
        vBox.textContent = `Смесь богатая (коррекция ${sumTrim.toFixed(1)}%). Проверьте датчик расхода воздуха (ДМРВ), герметичность форсунок или первый датчик кислорода.`;
      } else {
        vBox.className = "cs-verdict ok mt";
        vBox.textContent = `Топливная смесь в норме (суммарная коррекция ${sumTrim.toFixed(1)}%). Подсоса воздуха и перелива не видно.`;
      }
    }
  }

  $("refreshCylBtn").addEventListener("click", async () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    const tids = ["A2", "A3", "A4", "A5"];
    for (let i = 0; i < 4; i++) {
      try {
        const raw = await sendObd("06" + tids[i], 1000);
        const bytes = parsePidBytes(raw, tids[i], 0x46);
        const count = bytes && bytes.length >= 3 ? (bytes[1]*256 + bytes[2]) : 0;
        $("cyl" + (i + 1)).textContent = count;
      } catch (_) {
        $("cyl" + (i + 1)).textContent = "Н/Д";
      }
    }
  });

  // --- POLLING ---
  async function pollOnce() {
    if (!connected) return;
    const now = performance.now();
    const dtSec = lastPollTime ? (now - lastPollTime) / 1000 : 0.5;
    lastPollTime = now;

    const onSensorsScreen = $("screen-sensors").classList.contains("active");
    const corePids = ["0C", "0D", "05", "06", "07", "0B", "33", "10", "42", "44", "14", "15"];
    const targetPids = onSensorsScreen
      ? PIDS.filter((p) => activeSensorGroup === "all" || p.group === activeSensorGroup || corePids.includes(p.pid))
      : PIDS.filter((p) => corePids.includes(p.pid));

    for (const p of targetPids) {
      try {
        const bytes = parsePidBytes(await sendObd("01" + p.pid, 600, 0), p.pid);
        if (bytes && bytes.length >= 1) {
          const val = p.fn(bytes);
          latestValues[p.pid] = Number(val);
          const el = $("val_pid_" + p.pid);
          if (el) el.innerHTML = `${val} <small style="font-size:11px;color:#90a4ae;">${p.unit}</small>`;
        }
      } catch (_) {}
    }

    for (const cp of customPids) {
      try {
        const raw = await sendObd(cp.cmd, 650, 0);
        const tokens = raw.replace(/:/g, " ").split(/\s+/)
          .filter((t) => /^[0-9A-Fa-f]{2}$/.test(t))
          .map((t) => parseInt(t, 16));
        if (tokens.length >= 3) {
          const A = tokens[2] || 0, B = tokens[3] || 0, C = tokens[4] || 0, D = tokens[5] || 0;
          const fn = new Function("A", "B", "C", "D", `return (${cp.formula});`);
          const res = fn(A, B, C, D);
          const el = document.getElementById("cp_val_" + cp.id);
          if (el) el.textContent = (Number.isFinite(res) ? Number(res).toFixed(1) : res) + " " + cp.unit;
        }
      } catch (_) {}
    }

    const mapKpa = latestValues["0B"] || 0;
    const baroKpa = latestValues["33"] || 100;
    const boostBar = (mapKpa - baroKpa) / 100;

    const lambda = latestValues["44"] || 1.0;
    $("cAfr").textContent = (lambda * 14.7).toFixed(1) + " : 1";

    const maf = latestValues["10"] || 0;
    const fuelLh = maf > 0 ? (maf * 3600) / (14.7 * 745) : 0;
    $("cFuelH").textContent = fuelLh.toFixed(1) + " л/ч";

    const speed = latestValues["0D"] || 0;
    $("cFuel100").textContent = speed > 4 ? ((fuelLh / speed) * 100).toFixed(1) + " л" : "—";

    if (speed > 0 && dtSec > 0 && dtSec < 5) {
      tripDistKm += (speed * dtSec) / 3600;
      tripFuelL += (fuelLh * dtSec) / 3600;
      $("tripDistVal").textContent = tripDistKm.toFixed(2) + " км";
      $("tripFuelVal").textContent = tripFuelL.toFixed(3) + " л";
      $("tripAvgVal").textContent = tripDistKm > 0.05 ? ((tripFuelL / tripDistKm) * 100).toFixed(1) + " л/100 км" : "0.0 л/100 км";
    }

    const rpm = latestValues["0C"] || 0;
    updateGauges(rpm, speed, latestValues["05"], boostBar, latestValues["42"]);
    pushChart(rpm);
    updateAccel(speed);
    updateMisfireDashboard();
    checkAlerts();

    telemetryLog.push({
      time: new Date().toISOString(),
      rpm,
      speed,
      coolant: latestValues["05"] ?? "",
      map: mapKpa,
      maf,
      stft: latestValues["06"] ?? "",
      ltft: latestValues["07"] ?? "",
      fuelLh: fuelLh.toFixed(2)
    });
    $("logCountVal").textContent = telemetryLog.length;
  }

  function startPolling() {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    if (pollTimer) return;
    lastPollTime = performance.now();
    ["dashPollBtn", "sensorsPollBtn", "misfirePollBtn"].forEach((id) => {
      $(id).textContent = "Пауза";
      $(id).classList.replace("primary", "danger");
    });
    pollTimer = setInterval(pollOnce, 450);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    ["dashPollBtn", "sensorsPollBtn", "misfirePollBtn"].forEach((id) => {
      $(id).textContent = "Старт";
      $(id).classList.replace("danger", "primary");
    });
  }

  ["dashPollBtn", "sensorsPollBtn", "misfirePollBtn"].forEach((id) => {
    $(id).addEventListener("click", () => pollTimer ? stopPolling() : startPolling());
  });

  function pushChart(rpm) {
    rpmHistory.push(rpm);
    if (rpmHistory.length > 50) rpmHistory.shift();
    const canvas = $("rpmChart");
    const ctx = canvas.getContext("2d");
    const w = canvas.width = canvas.clientWidth || 320;
    const h = canvas.height = 125;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#2196f3";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    rpmHistory.forEach((val, idx) => {
      const x = (idx / 49) * w;
      const y = h - (Math.min(7000, val) / 7000) * (h - 16) - 8;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  // Custom PIDs
  function renderCustomPids() {
    const box = $("customPidList");
    box.innerHTML = customPids.map((cp) =>
      `<div class="cs-sensor-row"><div><div class="cs-s-name">${cp.name}</div><div class="cs-s-sub">${cp.cmd}</div></div><div class="cs-s-val" id="cp_val_${cp.id}">— ${cp.unit}</div></div>`
    ).join("");
  }

  $("addCustomPidBtn").addEventListener("click", () => {
    const name = $("cpName").value.trim();
    const cmd = $("cpCmd").value.trim().toUpperCase();
    const formula = $("cpFormula").value.trim();
    const unit = $("cpUnit").value.trim() || "";
    if (!name || !cmd || !formula) return alert("Заполните название, команду и формулу");
    customPids.push({ id: Date.now(), name, cmd, formula, unit });
    localStorage.setItem("autopulse_custom_pids", JSON.stringify(customPids));
    renderCustomPids();
    $("cpName").value = "";
    $("cpCmd").value = "";
    $("cpFormula").value = "";
  });

  // --- DTC & FREEZE FRAME ---
  $("readDtcBtn").addEventListener("click", async () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    try {
      const stored = parseDtcList(await sendObd("03", 2500), 0x43);
      const pending = parseDtcList(await sendObd("07", 2500), 0x47);
      const permanent = parseDtcList(await sendObd("0A", 2500), 0x4A);
      const list = $("dtcList");
      list.innerHTML = "";
      const total = stored.length + pending.length + permanent.length;
      $("dtcSummary").textContent = total
        ? `Найдено ошибок: ${total} (Активных: ${stored.length}, Ожидаемых: ${pending.length}, Нестираемых: ${permanent.length})`
        : "Ошибок в памяти ЭБУ не обнаружено — всё чисто!";

      stored.forEach((c) => renderDtc(c, "Активная ошибка (Mode 03)", ""));
      pending.forEach((c) => renderDtc(c, "Ожидаемая ошибка (Mode 07)", "pending"));
      permanent.forEach((c) => renderDtc(c, "Нестираемая ошибка (Mode 0A)", "permanent"));
    } catch (e) {
      alert("Ошибка чтения: " + e.message);
    }
  });

  function renderDtc(code, status, cls) {
    const div = document.createElement("div");
    div.className = "dtc-item " + cls;
    const desc = DTC_DB[code] || "Заводской код производителя";
    div.innerHTML = `<div class="dtc-code">${code} • ${status}</div><div class="dtc-desc">${desc}</div>`;
    $("dtcList").appendChild(div);
  }

  $("clearDtcBtn").addEventListener("click", async () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    if (!confirm("Сбросить ошибки и погасить лампу Check Engine?")) return;
    try {
      await sendObd("04", 2500);
      $("dtcList").innerHTML = "";
      $("dtcSummary").textContent = "Ошибки сброшены, Check Engine погашен.";
    } catch (e) {
      alert("Ошибка сброса: " + e.message);
    }
  });

  $("readFreezeBtn").addEventListener("click", async () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    try {
      const bRpm = parsePidBytes(await sendObd("020C00", 1500), "0C", 0x42);
      const bCool = parsePidBytes(await sendObd("020500", 1500), "05", 0x42);
      const bSpd = parsePidBytes(await sendObd("020D00", 1500), "0D", 0x42);
      const bLoad = parsePidBytes(await sendObd("020400", 1500), "04", 0x42);
      if (!bRpm && !bCool && !bSpd) {
        $("freezeBox").innerHTML = "<div class='cs-hint-text'>Стоп-кадр пуст (ошибок не фиксировалось).</div>";
        return;
      }
      const rpm = bRpm && bRpm.length >= 3 ? Math.round((bRpm[1]*256 + bRpm[2])/4) : "—";
      const cool = bCool && bCool.length >= 2 ? (bCool[1] - 40) + " °C" : "—";
      const spd = bSpd && bSpd.length >= 2 ? bSpd[1] + " км/ч" : "—";
      const load = bLoad && bLoad.length >= 2 ? Math.round(bLoad[1]*100/255) + " %" : "—";
      $("freezeBox").innerHTML = `
        <div class="cs-kv"><span>Обороты при сбое:</span><strong>${rpm} об/мин</strong></div>
        <div class="cs-kv"><span>Скорость авто:</span><strong>${spd}</strong></div>
        <div class="cs-kv"><span>Температура ОЖ:</span><strong>${cool}</strong></div>
        <div class="cs-kv"><span>Нагрузка на мотор:</span><strong>${load}</strong></div>
      `;
    } catch (e) {
      alert("Ошибка чтения стоп-кадра: " + e.message);
    }
  });

  // --- PRE-PURCHASE CHECKLIST ---
  $("runInspectBtn").addEventListener("click", async () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    try {
      const b01 = parsePidBytes(await sendObd("0101", 2000), "01");
      const milOn = b01 ? (b01[0] & 0x80) !== 0 : false;
      const dtcCnt = b01 ? (b01[0] & 0x7F) : 0;
      const incompleteMonitors = b01 && b01.length >= 4 ? b01[3] : 0;

      const b31 = parsePidBytes(await sendObd("0131", 2000), "31");
      const kmClear = b31 && b31.length >= 2 ? (b31[0]*256 + b31[1]) : null;

      const b30 = parsePidBytes(await sendObd("0130", 2000), "30");
      const warmups = b30 && b30.length >= 1 ? b30[0] : null;

      const stored = parseDtcList(await sendObd("03", 2000), 0x43);
      const pending = parseDtcList(await sendObd("07", 2000), 0x47);
      const permDtcs = parseDtcList(await sendObd("0A", 2000), 0x4A);

      const bLtft = parsePidBytes(await sendObd("0107", 2000), "07");
      const ltft = bLtft ? ((bLtft[0] - 128) * 100 / 128) : 0;

      const redFlags = [];
      if (milOn || stored.length) redFlags.push(`Горит Check Engine / есть активные ошибки (${stored.join(", ") || dtcCnt})`);
      if (permDtcs.length) redFlags.push(`В памяти висят нестираемые ошибки: ${permDtcs.join(", ")}`);
      if ((kmClear !== null && kmClear < 100) || (warmups !== null && warmups < 5)) {
        redFlags.push(`Ошибки сбрасывали прямо перед продажей (${kmClear ?? "?"} км / ${warmups ?? "?"} прогревов назад)!`);
      }
      if (incompleteMonitors) redFlags.push("Не завершены тесты экологии (вероятно, недавно снимали клемму АКБ)");
      if (pending.length) redFlags.push(`Есть скрытые ожидаемые ошибки: ${pending.join(", ")}`);
      if (Math.abs(ltft) > 8) redFlags.push(`Отклонение топливной коррекции LTFT: ${ltft.toFixed(1)}%`);

      const vBox = $("inspectVerdict");
      vBox.classList.remove("hidden");
      if (redFlags.length === 0) {
        vBox.className = "cs-verdict ok mt";
        vBox.innerHTML = "<strong>ВЕРДИКТ: ВСЁ ЧИСТО.</strong> Следов сброса ошибок перед продажей нет, мониторы готовы, коррекции топлива в норме.";
      } else if (redFlags.length <= 2 && !milOn && !permDtcs.length) {
        vBox.className = "cs-verdict warn mt";
        vBox.innerHTML = "<strong>ВЕРДИКТ: ЕСТЬ ЗАМЕЧАНИЯ.</strong><br>• " + redFlags.join("<br>• ");
      } else {
        vBox.className = "cs-verdict bad mt";
        vBox.innerHTML = "<strong>ВЕРДИКТ: ВНИМАНИЕ! ОБНАРУЖЕНЫ ПРОБЛЕМЫ ИЛИ СБРОС ОШИБОК:</strong><br>• " + redFlags.join("<br>• ");
      }

      $("inspectResult").innerHTML = `
        <div class="cs-kv"><span>Лампа Check Engine:</span><span class="${milOn ? "badge-bad" : "badge-ok"}">${milOn ? `ГОРИТ (${dtcCnt})` : "Погашена"}</span></div>
        <div class="cs-kv"><span>Пробег после сброса ошибок:</span><strong>${kmClear !== null ? kmClear + " км" : "Н/Д"}</strong></div>
        <div class="cs-kv"><span>Прогревов после сброса:</span><strong>${warmups !== null ? warmups : "Н/Д"}</strong></div>
        <div class="cs-kv"><span>Готовность систем (I/M):</span><span class="${incompleteMonitors ? "badge-warn" : "badge-ok"}">${incompleteMonitors ? "Не завершены" : "Готовы"}</span></div>
        <div class="cs-kv"><span>Нестираемые коды (0A):</span><span class="${permDtcs.length ? "badge-bad" : "badge-ok"}">${permDtcs.length ? permDtcs.join(", ") : "Нет"}</span></div>
        <div class="cs-kv"><span>Долгая коррекция смеси (LTFT):</span><span class="${Math.abs(ltft) <= 8 ? "badge-ok" : "badge-warn"}">${ltft.toFixed(1)}%</span></div>
      `;

      lastInspectionReport = [
        "ОТЧЁТ ОСМОТРА АВТОМОБИЛЯ (Car Scanner ELM OBD2)",
        `Дата: ${new Date().toLocaleString("ru-RU")}`,
        `Авто: ${$("makeVal").textContent} — ${$("modelVal").textContent}`,
        `VIN: ${$("vinVal").textContent}`,
        `Check Engine: ${milOn ? "ГОРИТ" : "Погашена"} | Пробег после сброса: ${kmClear ?? "Н/Д"} км | Прогревов: ${warmups ?? "Н/Д"}`,
        `Ошибки: ${stored.join(", ") || "нет"} | Ожидаемые: ${pending.join(", ") || "нет"} | Нестираемые: ${permDtcs.join(", ") || "нет"}`,
        `LTFT: ${ltft.toFixed(1)}%`,
        redFlags.length ? "Замечания:
- " + redFlags.join("
- ") : "Вердикт: замечаний не выявлено."
      ].join("\n");
      $("saveBuyReportBtn").classList.remove("hidden");
    } catch (e) {
      alert("Ошибка проверки: " + e.message);
    }
  });

  $("saveBuyReportBtn").addEventListener("click", () => {
    if (!lastInspectionReport) return;
    if (hasNative) {
      const res = JSON.parse(window.AndroidObd.saveExportFile(`inspection_${Date.now()}.txt`, "text/plain", lastInspectionReport));
      if (res.ok) alert("Отчёт сохранён: " + res.path);
      else alert("Ошибка сохранения: " + res.error);
    } else {
      alert(lastInspectionReport);
    }
  });

  // --- BEFORE / AFTER SNAPSHOTS ---
  async function captureSnapshot(label) {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    const bRpm = parsePidBytes(await sendObd("010C", 1000), "0C");
    const bStft = parsePidBytes(await sendObd("0106", 1000), "06");
    const bLtft = parsePidBytes(await sendObd("0107", 1000), "07");
    const bMap = parsePidBytes(await sendObd("010B", 1000), "0B");
    const dtcs = parseDtcList(await sendObd("03", 1500), 0x43);
    return {
      label,
      time: new Date().toLocaleTimeString("ru-RU"),
      rpm: bRpm && bRpm.length >= 2 ? Math.round((bRpm[0]*256 + bRpm[1])/4) : 0,
      stft: bStft ? Number(((bStft[0]-128)*100/128).toFixed(1)) : 0,
      ltft: bLtft ? Number(((bLtft[0]-128)*100/128).toFixed(1)) : 0,
      map: bMap ? bMap[0] : 0,
      dtcs
    };
  }

  function renderCompare() {
    const box = $("compareBox");
    if (!snapBefore && !snapAfter) return;
    if (snapBefore && !snapAfter) {
      box.innerHTML = `Снимок «ДО» (${snapBefore.time}) записан: ХХ ${snapBefore.rpm} об/мин, STFT ${snapBefore.stft}%, LTFT ${snapBefore.ltft}%, MAP ${snapBefore.map} кПа. Теперь нажмите «Записать ПОСЛЕ».`;
      return;
    }
    if (!snapBefore && snapAfter) {
      box.innerHTML = `Снимок «ПОСЛЕ» (${snapAfter.time}) записан. Сделайте также «Записать ДО».`;
      return;
    }
    const dLtft = (snapAfter.ltft - snapBefore.ltft).toFixed(1);
    const dStft = (snapAfter.stft - snapBefore.stft).toFixed(1);
    box.innerHTML = `
      <div class="cs-kv"><span>Обороты (До → После):</span><strong>${snapBefore.rpm} → ${snapAfter.rpm} об/мин</strong></div>
      <div class="cs-kv"><span>Быстрая коррекция STFT:</span><strong>${snapBefore.stft}% → ${snapAfter.stft}% (${dStft >= 0 ? "+"+dStft : dStft}%)</strong></div>
      <div class="cs-kv"><span>Долгая коррекция LTFT:</span><strong>${snapBefore.ltft}% → ${snapAfter.ltft}% (${dLtft >= 0 ? "+"+dLtft : dLtft}%)</strong></div>
      <div class="cs-kv"><span>Давление впуска MAP:</span><strong>${snapBefore.map} → ${snapAfter.map} кПа</strong></div>
      <div class="cs-kv"><span>Ошибки (До → После):</span><strong>${snapBefore.dtcs.join(", ") || "нет"} → ${snapAfter.dtcs.join(", ") || "нет"}</strong></div>
    `;
  }

  $("snapBeforeBtn").addEventListener("click", async () => {
    try { snapBefore = await captureSnapshot("ДО"); renderCompare(); } catch (e) { alert(e.message); }
  });
  $("snapAfterBtn").addEventListener("click", async () => {
    try { snapAfter = await captureSnapshot("ПОСЛЕ"); renderCompare(); } catch (e) { alert(e.message); }
  });

  // --- ACCEL 0-60 / 0-100 / 60-100 / 402M ---
  function updateAccel(speed) {
    $("accelSpeed").textContent = `${speed} км/ч`;
    const now = performance.now();

    if (accelState === "armed") {
      const mode = $("dragTargetSelect").value;
      if (mode === "60_100" && speed >= 60) {
        accelState = "running";
        accelStartMs = now;
        lastAccelStepMs = now;
        $("accelStatus").textContent = "Замер 60–100 км/ч пошёл!";
      } else if (mode !== "60_100" && speed > 1) {
        accelState = "running";
        accelStartMs = now;
        lastAccelStepMs = now;
        distRunMeters = 0;
        $("accelStatus").textContent = "Разгон пошёл!";
      }
    }

    if (accelState === "running") {
      const elapsedSec = (now - accelStartMs) / 1000;
      const stepSec = (now - lastAccelStepMs) / 1000;
      lastAccelStepMs = now;
      distRunMeters += (speed / 3.6) * stepSec;

      $("accelTimer").textContent = `${elapsedSec.toFixed(2)} с`;

      if (t60 === null && speed >= 60) t60 = elapsedSec;
      if (speed >= 60 && start60_100Ms === null) start60_100Ms = now;
      if (t100 === null && speed >= 100) {
        t100 = elapsedSec;
        if (start60_100Ms !== null) t60_100 = (now - start60_100Ms) / 1000;
        const mass = Number($("carMassInput").value) || 1380;
        const vMs = 100 / 3.6;
        const avgPowerW = (0.5 * mass * vMs * vMs) / t100;
        const hp = Math.round((avgPowerW / 735.5) * 1.18);
        $("accelPower").textContent = `Расчётная мощность: ~${hp} л.с.`;
      }
      if (t402 === null && distRunMeters >= 402) t402 = elapsedSec;

      $("accelSplits").textContent =
        `0–60: ${t60 ? t60.toFixed(2)+"с" : "—"} • ` +
        `0–100: ${t100 ? t100.toFixed(2)+"с" : "—"} • ` +
        `60–100: ${t60_100 ? t60_100.toFixed(2)+"с" : "—"} • ` +
        `402м: ${t402 ? t402.toFixed(2)+"с" : Math.round(distRunMeters)+"м"}`;

      const target = $("dragTargetSelect").value;
      if ((target === "60" && t60 !== null) ||
          (target === "60_100" && speed >= 100) ||
          (target === "100" && t100 !== null && t402 !== null)) {
        accelState = "done";
        $("accelStatus").textContent = "Замер завершён!";
      }
    }
  }

  $("accelArmBtn").addEventListener("click", () => {
    if (!connected) return alert("Сначала нажмите «Подключить»");
    t60 = t100 = t60_100 = t402 = start60_100Ms = null;
    distRunMeters = 0;
    accelState = "armed";
    $("accelTimer").textContent = "0.00 с";
    $("accelStatus").textContent = "Готово! Начинайте разгон...";
    startPolling();
  });

  $("accelResetBtn").addEventListener("click", () => {
    accelState = "idle";
    t60 = t100 = t60_100 = t402 = start60_100Ms = null;
    $("accelTimer").textContent = "0.00 с";
    $("accelSplits").textContent = "0–60: — • 0–100: — • 60–100: — • 402м: —";
    $("accelStatus").textContent = "Нажмите «Готов к старту» и начинайте разгон";
  });

  // --- CSV & SHARE ---
  $("exportCsvBtn").addEventListener("click", () => {
    if (!telemetryLog.length) return alert("Сначала подключитесь к авто, чтобы записались данные");
    const header = "time,rpm,speed_kmh,coolant_c,map_kpa,maf_gs,stft_pct,ltft_pct,fuel_lh\n";
    const rows = telemetryLog.map((r) =>
      `${r.time},${r.rpm},${r.speed},${r.coolant},${r.map},${r.maf},${r.stft},${r.ltft},${r.fuelLh}`
    ).join("\n");
    const fname = `carscanner_${Date.now()}.csv`;
    if (hasNative) {
      const res = JSON.parse(window.AndroidObd.saveExportFile(fname, "text/csv", header + rows));
      if (res.ok) alert("CSV сохранён: " + res.path);
      else alert("Ошибка сохранения: " + res.error);
    } else {
      alert("Сохранение в Загрузки работает в Android APK");
    }
  });

  $("shareReportBtn").addEventListener("click", () => {
    const report = [
      "Отчёт диагностики Car Scanner ELM OBD2",
      `Авто: ${$("makeVal").textContent} — ${$("modelVal").textContent}`,
      `VIN: ${$("vinVal").textContent}`,
      `Ошибки: ${$("dtcSummary").textContent}`,
      `Поездка: ${$("tripDistVal").textContent}, расход ${$("tripAvgVal").textContent}`
    ].join("\n");
    if (hasNative) window.AndroidObd.shareText("Отчёт диагностики OBD2", report);
    else alert(report);
  });

  // Init
  buildSensorList();
  renderDictionary();
  renderGarage();
  renderCustomPids();
  updateModeUI();
})();
