(function () {
  var hasNative = typeof window.AndroidObd !== "undefined";
  function $(id) { return document.getElementById(id); }

  function showMsg(text) {
    var box = $("toastMsg");
    if (!box) return;
    box.textContent = text;
    box.classList.remove("hidden");
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(function () {
      box.classList.add("hidden");
    }, 4500);
  }

  window.onerror = function (msg, url, line) {
    showMsg("Ошибка скрипта: " + msg + " (стр. " + line + ")");
  };

  function safeGetStorage(key, fallback) {
    try {
      var val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeSetStorage(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (e) {}
  }

  // --- NAVIGATION ---
  var SCREEN_TITLES = {
    home: "Car Scanner",
    dashboard: "Панель приборов",
    sensors: "Все датчики",
    dtc: "Ошибки (DTC)",
    misfire: "Троение и смесь",
    inspect: "Осмотр авто",
    perf: "Замер разгона",
    logs: "Запись данных",
    ecuinfo: "Паспорт авто",
    settings: "Настройки"
  };

  function openScreen(name) {
    var screens = document.querySelectorAll(".cs-screen");
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.remove("active");
    }
    var target = $("screen-" + name);
    if (target) target.classList.add("active");
    $("screenTitle").textContent = SCREEN_TITLES[name] || "Car Scanner";
    $("backHomeBtn").classList.toggle("hidden", name === "home");
    window.scrollTo(0, 0);
  }

  var tiles = document.querySelectorAll(".cs-tile");
  for (var t = 0; t < tiles.length; t++) {
    (function (tile) {
      tile.addEventListener("click", function () {
        openScreen(tile.getAttribute("data-target"));
      });
    })(tiles[t]);
  }
  $("backHomeBtn").addEventListener("click", function () { openScreen("home"); });
  $("settingsBtn").addEventListener("click", function () { openScreen("settings"); });

  // --- VIN / MODEL DATABASE ---
  var WMI_MAP = {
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

  var MODEL_HINTS = [
    { prefix: "XTAGFL11", model: "Lada Vesta / SW Cross 1.8 (ВАЗ-21179, М86)", norms: "ХХ: 780–840 об/мин • MAP: 31–36 кПа • LTFT: ±5%", weak: "ДМРВ/ДК1, катушки зажигания, гофра глушителя, подсос по впуску" },
    { prefix: "XTAGFL13", model: "Lada Vesta 1.6 (ВАЗ-21129, М86)", norms: "ХХ: 780–840 об/мин • MAP: 30–35 кПа • LTFT: ±5%", weak: "Катушки, датчик фаз, клапан абсорбера EVAP" },
    { prefix: "XTAGAB", model: "Lada Granta / Kalina (М74 / М86)", norms: "ХХ: 800–860 об/мин • MAP: 31–37 кПа • LTFT: ±6%", weak: "ДПДЗ/РХХ, ДК1, модуль зажигания" },
    { prefix: "XW8ZZZ5N", model: "VW Tiguan (5N / AD1) TSI", norms: "ХХ: 720–780 об/мин • MAP: 29–35 кПа (атм) • LTFT: ±6%", weak: "Цепь ГРМ (P0016), маслоотделитель (P0171), актуатор турбины (P0299)" },
    { prefix: "XW8ZZZ3C", model: "VW Passat / Skoda Superb TSI", norms: "ХХ: 720–780 об/мин • LTFT: ±6%", weak: "ТНВД, форсунки, цепь ГРМ, байпас турбины" },
    { prefix: "TMB", model: "Skoda Octavia / Rapid / Kodiaq", norms: "ХХ: 720–800 об/мин • LTFT: ±6%", weak: "Клапан фазорегулятора, катушки, герметичность впуска" },
    { prefix: "Z94C", model: "Kia Rio / Hyundai Solaris (G4FC / G4FG 1.6)", norms: "ХХ: 680–750 об/мин • MAP: 29–34 кПа • LTFT: ±5%", weak: "Разрушение катализатора (P0420), датчик коленвала (P0335)" },
    { prefix: "JTD", model: "Toyota Camry / Corolla (DENSO)", norms: "ХХ: 650–720 об/мин • MAF: 2.3–3.1 г/с • LTFT: ±5%", weak: "Загрязнение ДМРВ и дроссельной заслонки, клапан VVT-i" }
  ];

  var YEAR_CODES = {
    "A": 2010, "B": 2011, "C": 2012, "D": 2013, "E": 2014, "F": 2015,
    "G": 2016, "H": 2017, "J": 2018, "K": 2019, "L": 2020, "M": 2021,
    "N": 2022, "P": 2023, "R": 2024, "S": 2025, "T": 2026
  };

  function lookupCarProfile(vin) {
    if (!vin) return null;
    for (var i = 0; i < MODEL_HINTS.length; i++) {
      if (vin.indexOf(MODEL_HINTS[i].prefix) === 0) return MODEL_HINTS[i];
    }
    return null;
  }

  function verifyVinChecksum(vin) {
    if (!vin || vin.length !== 17) return "Не применимо";
    var translit = {
      A:1,B:2,C:3,D:4,E:5,F:6,G:7,H:8,
      J:1,K:2,L:3,M:4,N:5,P:7,R:9,
      S:2,T:3,U:4,V:5,W:6,X:7,Y:8,Z:9,
      "0":0,"1":1,"2":2,"3":3,"4":4,"5":5,"6":6,"7":7,"8":8,"9":9
    };
    var weights = [8,7,6,5,4,3,2,10,0,9,8,7,6,5,4,3,2];
    var sum = 0;
    for (var i = 0; i < 17; i++) {
      var val = translit[vin[i]];
      if (val === undefined) return "Ошибка символа";
      sum += val * weights[i];
    }
    var rem = sum % 11;
    var expected = rem === 10 ? "X" : String(rem);
    return vin[8] === expected ? "Совпадает (" + expected + ")" : "Не сошлась (ожидалось " + expected + ", для РФ/ЕС норма)";
  }

  var DTC_DB = {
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

  var PIDS = [
    { pid: "0C", name: "Обороты двигателя", hint: "Норма ХХ: 680–850", unit: "об/мин", group: "core", fn: function(b){ return Math.round((b[0]*256 + b[1])/4); } },
    { pid: "0D", name: "Скорость автомобиля", hint: "По датчику ЭБУ", unit: "км/ч", group: "core", fn: function(b){ return b[0]; } },
    { pid: "05", name: "Температура охлаждающей жидкости", hint: "Рабочая: 85–98 °C", unit: "°C", group: "core", fn: function(b){ return b[0] - 40; } },
    { pid: "04", name: "Расчётная нагрузка на двигатель", hint: "На ХХ обычно 18–26%", unit: "%", group: "core", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "11", name: "Положение дроссельной заслонки", hint: "На ХХ: 10–16%", unit: "%", group: "core", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "0E", name: "Угол опережения зажигания (УОЗ)", hint: "На ХХ: +5° .. +15°", unit: "°", group: "core", fn: function(b){ return (b[0]/2 - 64).toFixed(1); } },
    { pid: "0B", name: "Давление во впускном коллекторе (MAP)", hint: "Атмо ХХ: 28–38 кПа", unit: "кПа", group: "air", fn: function(b){ return b[0]; } },
    { pid: "33", name: "Атмосферное давление (BARO)", hint: "Около 99–102 кПа", unit: "кПа", group: "air", fn: function(b){ return b[0]; } },
    { pid: "10", name: "Массовый расход воздуха (MAF)", hint: "Норма ХХ: 2.0–3.2 г/с", unit: "г/с", group: "air", fn: function(b){ return ((b[0]*256 + b[1])/100).toFixed(2); } },
    { pid: "0F", name: "Температура воздуха на впуске", hint: "Зависит от подкапотки", unit: "°C", group: "air", fn: function(b){ return b[0] - 40; } },
    { pid: "46", name: "Температура наружного воздуха", hint: "Датчик бампера", unit: "°C", group: "air", fn: function(b){ return b[0] - 40; } },
    { pid: "06", name: "Краткосрочная коррекция топлива (STFT)", hint: "Норма: -8% .. +8%", unit: "%", group: "fuel", fn: function(b){ return ((b[0]-128)*100/128).toFixed(1); } },
    { pid: "07", name: "Долгосрочная коррекция топлива (LTFT)", hint: "Норма: -8% .. +8%", unit: "%", group: "fuel", fn: function(b){ return ((b[0]-128)*100/128).toFixed(1); } },
    { pid: "08", name: "Краткосрочная коррекция Банк 2", hint: "Для V6 / V8 моторов", unit: "%", group: "fuel", fn: function(b){ return ((b[0]-128)*100/128).toFixed(1); } },
    { pid: "09", name: "Долгосрочная коррекция Банк 2", hint: "Для V6 / V8 моторов", unit: "%", group: "fuel", fn: function(b){ return ((b[0]-128)*100/128).toFixed(1); } },
    { pid: "44", name: "Коэффициент избытка воздуха (Lambda)", hint: "Идеал стехиометрии: 1.00", unit: "λ", group: "fuel", fn: function(b){ return ((b[0]*256 + b[1])*2/65536).toFixed(3); } },
    { pid: "0A", name: "Давление топлива", hint: "Распределённый впрыск", unit: "кПа", group: "fuel", fn: function(b){ return b[0]*3; } },
    { pid: "22", name: "Давление в топливной рампе (отн.)", hint: "Относительно коллектора", unit: "кПа", group: "fuel", fn: function(b){ return ((b[0]*256 + b[1])*0.079).toFixed(0); } },
    { pid: "23", name: "Давление в рампе (прямой впрыск GDI)", hint: "ТНВД: 3000–15000 кПа", unit: "кПа", group: "fuel", fn: function(b){ return (b[0]*256 + b[1])*10; } },
    { pid: "2F", name: "Уровень топлива в баке", hint: "По датчику уровня", unit: "%", group: "fuel", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "5E", name: "Расход топлива по ЭБУ", hint: "Прямой расчёт форсунок", unit: "л/ч", group: "fuel", fn: function(b){ return ((b[0]*256 + b[1])/20).toFixed(2); } },
    { pid: "14", name: "Датчик кислорода 1 (до катализатора)", hint: "Пульсация 0.1–0.9 В", unit: "В", group: "fuel", fn: function(b){ return (b[0]/200).toFixed(2); } },
    { pid: "15", name: "Датчик кислорода 2 (после катализатора)", hint: "Ровно ~0.6–0.8 В", unit: "В", group: "fuel", fn: function(b){ return (b[0]/200).toFixed(2); } },
    { pid: "42", name: "Напряжение бортовой сети (ЭБУ)", hint: "Норма зарядки: 13.6–14.6 В", unit: "В", group: "core", fn: function(b){ return ((b[0]*256 + b[1])/1000).toFixed(2); } },
    { pid: "43", name: "Абсолютная нагрузка двигателя", hint: "Наполнение цилиндров", unit: "%", group: "core", fn: function(b){ return Math.round((b[0]*256 + b[1])*100/255); } },
    { pid: "45", name: "Относительное положение дросселя", hint: "От упора закрытия", unit: "%", group: "core", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "47", name: "Положение дросселя B", hint: "Второй канал датчика", unit: "%", group: "core", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "49", name: "Положение педали газа (канал D)", hint: "Отпущена: ~14–16%", unit: "%", group: "core", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "4A", name: "Положение педали газа (канал E)", hint: "Контрольный канал", unit: "%", group: "core", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "4C", name: "Команда привода дросселя", hint: "Заданный угол ЭБУ", unit: "%", group: "core", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "2C", name: "Заданное открытие клапана EGR", hint: "Рециркуляция газов", unit: "%", group: "air", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "2D", name: "Ошибка клапана EGR", hint: "Норма около 0%", unit: "%", group: "air", fn: function(b){ return ((b[0]-128)*100/128).toFixed(1); } },
    { pid: "2E", name: "Продувка клапана абсорбера (EVAP)", hint: "Вентиляция бака", unit: "%", group: "fuel", fn: function(b){ return Math.round(b[0]*100/255); } },
    { pid: "3C", name: "Температура катализатора (датчик 1)", hint: "Рабочая: 350–750 °C", unit: "°C", group: "air", fn: function(b){ return ((b[0]*256 + b[1])/10 - 40).toFixed(0); } },
    { pid: "3E", name: "Температура катализатора (датчик 2)", hint: "Выход катализатора", unit: "°C", group: "air", fn: function(b){ return ((b[0]*256 + b[1])/10 - 40).toFixed(0); } },
    { pid: "5C", name: "Температура моторного масла", hint: "Если есть датчик в картере", unit: "°C", group: "core", fn: function(b){ return b[0] - 40; } },
    { pid: "1F", name: "Время работы после запуска мотора", hint: "С момента пуска", unit: "сек", group: "core", fn: function(b){ return b[0]*256 + b[1]; } },
    { pid: "21", name: "Пробег с горящим Check Engine", hint: "0 км, если лампа не горит", unit: "км", group: "core", fn: function(b){ return b[0]*256 + b[1]; } },
    { pid: "30", name: "Прогревов мотора после сброса ошибок", hint: "Менее 5 = недавно сбрасывали", unit: "раз", group: "core", fn: function(b){ return b[0]; } },
    { pid: "31", name: "Пробег после сброса ошибок", hint: "Менее 100 км = свежий сброс", unit: "км", group: "core", fn: function(b){ return b[0]*256 + b[1]; } },
    { pid: "4D", name: "Время работы мотора с Check Engine", hint: "В минутах", unit: "мин", group: "core", fn: function(b){ return b[0]*256 + b[1]; } },
    { pid: "4E", name: "Время после сброса ошибок", hint: "В минутах", unit: "мин", group: "core", fn: function(b){ return b[0]*256 + b[1]; } }
  ];

  var SIM_PROFILES = {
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
  var connected = false;
  var simMode = false;
  var simTick = 0;
  var pollTimer = null;
  var lastPollTime = 0;
  var lastBeepTime = 0;
  var lastInspectionReport = "";
  var activeSensorGroup = "all";
  var rpmHistory = [];
  var latestValues = {};
  var telemetryLog = [];
  var customPids = [];
  try { customPids = JSON.parse(safeGetStorage("autopulse_custom_pids", "[]")); } catch (e) { customPids = []; }
  var snapBefore = null;
  var snapAfter = null;

  var tripDistKm = 0;
  var tripFuelL = 0;
  var accelState = "idle";
  var accelStartMs = 0;
  var t60 = null, t100 = null, t60_100 = null, t402 = null;
  var start60_100Ms = null;
  var distRunMeters = 0;
  var lastAccelStepMs = 0;

  function log(msg) {
    var el = $("consoleLog");
    if (!el) return;
    el.textContent += "\n> " + msg;
    el.scrollTop = el.scrollHeight;
  }

  function setStatus(elmOk, ecuOk, elmText, ecuText) {
    $("elmDot").className = "cs-dot " + (elmOk ? "on" : "off");
    $("ecuDot").className = "cs-dot " + (ecuOk ? "on" : "off");
    $("elmStatusText").textContent = elmText;
    $("ecuStatusText").textContent = ecuText;
  }

  function buildSensorList() {
    var box = $("sensorListRows");
    box.innerHTML = "";
    for (var i = 0; i < PIDS.length; i++) {
      var p = PIDS[i];
      var row = document.createElement("div");
      row.className = "cs-sensor-row";
      row.id = "row_pid_" + p.pid;
      row.setAttribute("data-group", p.group);
      row.setAttribute("data-search", (p.name + " " + p.hint + " " + p.pid).toLowerCase());
      row.innerHTML =
        '<div><div class="cs-s-name">' + p.name + '</div><div class="cs-s-sub">' + p.hint + ' • PID ' + p.pid + '</div></div>' +
        '<div class="cs-s-val" id="val_pid_' + p.pid + '">— <small style="font-size:11px;color:#90a4ae;">' + p.unit + '</small></div>';
      box.appendChild(row);
    }
    filterSensors();
  }

  function filterSensors() {
    var q = ($("sensorSearchInput").value || "").trim().toLowerCase();
    var rows = document.querySelectorAll("#sensorListRows .cs-sensor-row");
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      var matchGrp = activeSensorGroup === "all" || row.getAttribute("data-group") === activeSensorGroup;
      var matchText = !q || row.getAttribute("data-search").indexOf(q) >= 0;
      row.classList.toggle("hidden", !(matchGrp && matchText));
    }
  }

  var chips = document.querySelectorAll(".cs-chip");
  for (var c = 0; c < chips.length; c++) {
    (function (chip) {
      chip.addEventListener("click", function () {
        for (var j = 0; j < chips.length; j++) chips[j].classList.remove("active");
        chip.classList.add("active");
        activeSensorGroup = chip.getAttribute("data-grp");
        filterSensors();
      });
    })(chips[c]);
  }
  $("sensorSearchInput").addEventListener("input", filterSensors);

  function renderDictionary(query) {
    var q = (query || "").trim().toUpperCase();
    var box = $("dtcDictList");
    box.innerHTML = "";
    var keys = Object.keys(DTC_DB);
    var shown = 0;
    for (var i = 0; i < keys.length && shown < 15; i++) {
      var code = keys[i];
      var desc = DTC_DB[code];
      if (!q || code.indexOf(q) >= 0 || desc.toUpperCase().indexOf(q) >= 0) {
        var div = document.createElement("div");
        div.className = "dtc-item";
        div.innerHTML = '<div class="dtc-code">' + code + '</div><div class="dtc-desc">' + desc + '</div>';
        box.appendChild(div);
        shown++;
      }
    }
  }
  $("dtcSearchInput").addEventListener("input", function (e) { renderDictionary(e.target.value); });

  function saveToGarage(car) {
    if (!car.vin || car.vin.indexOf("Не отда") === 0) return;
    var garage = [];
    try { garage = JSON.parse(safeGetStorage("autopulse_garage", "[]")); } catch (e) { garage = []; }
    garage = garage.filter(function (x) { return x.vin !== car.vin; });
    garage.unshift({ vin: car.vin, make: car.make, year: car.year, date: new Date().toLocaleDateString("ru-RU") });
    safeSetStorage("autopulse_garage", JSON.stringify(garage.slice(0, 10)));
    renderGarage();
  }

  function renderGarage() {
    var garage = [];
    try { garage = JSON.parse(safeGetStorage("autopulse_garage", "[]")); } catch (e) { garage = []; }
    var box = $("garageList");
    if (!garage.length) return;
    box.innerHTML = garage.map(function (c) {
      return '<div class="garage-item"><strong>' + c.make + '</strong> ' + (c.year ? "(" + c.year + ")" : "") +
        '<br><span class="cs-hint-text">VIN: ' + c.vin + ' • ' + c.date + '</span></div>';
    }).join("");
  }

  function updateModeUI() {
    var mode = $("modeSelect").value;
    $("deviceBox").classList.toggle("hidden", mode !== "bt" && mode !== "ble" && mode !== "usb");
    $("wifiBox").classList.toggle("hidden", mode !== "wifi");
    $("usbBox").classList.toggle("hidden", mode !== "usb");
    $("simProfInline").classList.toggle("hidden", mode !== "sim");

    var modeNames = {
      sim: "Демо-режим (тестирование без автомобиля)",
      bt: "Обычный Bluetooth ELM327 v1.5",
      ble: "Bluetooth 4.0 / 5.0 LE (iCar Pro / Viecar)",
      wifi: "Wi-Fi адаптер (192.168.0.10:35000)",
      usb: "USB кабель через OTG переходник"
    };
    $("quickConnModeLabel").textContent = modeNames[mode] || "";
    if (mode === "bt" || mode === "ble" || mode === "usb") {
      refreshDeviceList();
    }
  }

  function refreshDeviceList() {
    var mode = $("modeSelect").value;
    var sel = $("deviceSelect");
    sel.innerHTML = "";
    if (!hasNative) {
      sel.innerHTML = '<option value="">Доступно в Android APK</option>';
      return;
    }
    var list = [];
    try {
      if (mode === "bt") list = JSON.parse(window.AndroidObd.getPairedDevices());
      if (mode === "ble") list = JSON.parse(window.AndroidObd.scanBleDevices());
      if (mode === "usb") list = JSON.parse(window.AndroidObd.getUsbDevices());
    } catch (e) {
      showMsg("Ошибка поиска устройств: " + e.message);
    }
    if (!list.length) {
      sel.innerHTML = '<option value="">Адаптеры не найдены (включите BT и нажмите Найти)</option>';
      return;
    }
    for (var i = 0; i < list.length; i++) {
      var d = list[i];
      var opt = document.createElement("option");
      opt.value = d.address || d.deviceId;
      opt.textContent = d.name + (d.address ? " (" + d.address + ")" : "");
      sel.appendChild(opt);
    }
  }

  $("modeSelect").addEventListener("change", updateModeUI);
  $("refreshDevicesBtn").addEventListener("click", function () {
    refreshDeviceList();
    if ($("modeSelect").value === "ble") {
      showMsg("Поиск BLE адаптеров (4 сек)...");
      setTimeout(refreshDeviceList, 2500);
    }
  });

  function sendObd(cmd, timeout, retries) {
    if (timeout === undefined) timeout = 2000;
    if (retries === undefined) retries = 1;
    return new Promise(function (resolve, reject) {
      if (simMode) {
        resolve(simulateCommand(cmd));
        return;
      }
      if (!hasNative) {
        reject(new Error("Нативный мост AndroidObd недоступен"));
        return;
      }
      var lastErr = null;
      for (var attempt = 0; attempt <= retries; attempt++) {
        var raw = window.AndroidObd.sendCommand(cmd, timeout);
        var parsed = JSON.parse(raw);
        if (parsed.ok) {
          if (parsed.latencyMs !== undefined) {
            $("pingBadge").textContent = "Отклик: " + parsed.latencyMs + " мс";
          }
          var out = parsed.data || "";
          if (out && out.indexOf("?") < 0) {
            resolve(out);
            return;
          }
        } else {
          lastErr = new Error(parsed.error || "Ошибка ELM327");
        }
        if (attempt < retries) {
          window.AndroidObd.flushBuffer();
        }
      }
      if (lastErr) reject(lastErr);
      else resolve("");
    });
  }

  function simulateCommand(cmd) {
    var p = SIM_PROFILES[$("simProfile").value];
    var c = cmd.trim().toUpperCase();
    simTick += 1;
    var accelerating = accelState === "running";
    var rpm = accelerating
      ? Math.min(6400, 2200 + simTick * 240)
      : p.baseRpm + Math.round(Math.sin(simTick * 0.35) * 55);
    var speed = accelerating ? Math.min(115, Math.round(simTick * 6.2)) : 0;

    if (c === "ATZ") return "ELM327 v1.5";
    if (c === "ATRV") return p.volt;
    if (c === "ATDP") return p.proto;
    if (c === "0902") {
      var hex = [];
      for (var i = 0; i < p.vin.length; i++) hex.push(("0" + p.vin.charCodeAt(i).toString(16)).slice(-2));
      return "7E8 10 14 49 02 01 " + hex.join(" ");
    }
    if (c === "0904") {
      var h2 = [];
      for (var j = 0; j < p.calid.length; j++) h2.push(("0" + p.calid.charCodeAt(j).toString(16)).slice(-2));
      return "49 04 01 " + h2.join(" ");
    }
    if (c === "0906") return "49 06 01 " + p.cvn.match(/.{2}/g).join(" ");
    if (c === "0100") return "7E8 06 41 00 BE 3F A8 13\n7E9 06 41 00 80 00 00 01";
    if (c === "010C") {
      var v = rpm * 4;
      return "41 0C " + ("0" + ((v >> 8) & 255).toString(16)).slice(-2) + " " + ("0" + (v & 255).toString(16)).slice(-2);
    }
    if (c === "010D") return "41 0D " + ("0" + speed.toString(16)).slice(-2);
    if (c === "0105") return "41 05 " + ("0" + (p.coolant + 40).toString(16)).slice(-2);
    if (c === "0104") return "41 04 " + ("0" + (accelerating ? 215 : 54).toString(16)).slice(-2);
    if (c === "0111") return "41 11 " + ("0" + (accelerating ? 220 : 36).toString(16)).slice(-2);
    if (c === "010E") return "41 0E 96";
    if (c === "010B") return "41 0B " + ("0" + (accelerating ? Math.min(210, p.map + 65) : p.map).toString(16)).slice(-2);
    if (c === "0133") return "41 33 " + ("0" + p.baro.toString(16)).slice(-2);
    if (c === "0110") {
      var m = Math.round((accelerating ? 42.5 : p.maf) * 100);
      return "41 10 " + ("0" + ((m >> 8) & 255).toString(16)).slice(-2) + " " + ("0" + (m & 255).toString(16)).slice(-2);
    }
    if (c === "010F") return "41 0F 43";
    if (c === "0146") return "41 46 3A";
    if (c === "0106") return "41 06 " + ("0" + Math.round((p.stft / 100 + 1) * 128).toString(16)).slice(-2);
    if (c === "0107") return "41 07 " + ("0" + Math.round((p.ltft / 100 + 1) * 128).toString(16)).slice(-2);
    if (c === "0144") return "41 44 80 00";
    if (c === "0114") return "41 14 " + ("0" + (simTick % 2 === 0 ? 0x24 : 0x9C).toString(16)).slice(-2) + " 80";
    if (c === "0115") return "41 15 8E 80";
    if (c === "0142") return "41 42 37 14";
    if (c === "0130") return "41 30 " + ("0" + p.warmups.toString(16)).slice(-2);
    if (c === "0131") {
      var km = p.kmSinceClear;
      return "41 31 " + ("0" + ((km >> 8) & 255).toString(16)).slice(-2) + " " + ("0" + (km & 255).toString(16)).slice(-2);
    }
    if (c === "0101") {
      var cnt = p.dtcs03.length;
      var mil = cnt > 0 ? 0x80 : 0x00;
      var readinessByte = p.kmSinceClear < 50 ? 0x1F : 0x00;
      return "41 01 " + ("0" + (mil | cnt).toString(16)).slice(-2) + " 07 65 " + ("0" + readinessByte.toString(16)).slice(-2);
    }
    if (c === "020C00") return "42 0C 00 22 60";
    if (c === "020500") return "42 05 00 84";
    if (c === "020D00") return "42 0D 00 3C";
    if (c === "020400") return "42 04 00 78";
    if (c === "06A2") return "46 A2 0B 00 " + ("0" + p.cylMisfires[0].toString(16)).slice(-2) + " 00 00 00 20";
    if (c === "06A3") return "46 A3 0B 00 " + ("0" + p.cylMisfires[1].toString(16)).slice(-2) + " 00 00 00 20";
    if (c === "06A4") return "46 A4 0B 00 " + ("0" + p.cylMisfires[2].toString(16)).slice(-2) + " 00 00 00 20";
    if (c === "06A5") return "46 A5 0B 00 " + ("0" + p.cylMisfires[3].toString(16)).slice(-2) + " 00 00 00 20";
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
    if (c.indexOf("22") === 0) return "62 " + c.substring(2, 6) + " 6E";
    return "OK";
  }

  function encodeDtcHex(code) {
    var firstMap = { P: 0, C: 1, B: 2, U: 3 };
    var b1 = (firstMap[code[0]] << 6) | (parseInt(code[1], 16) << 4) | parseInt(code[2], 16);
    var b2 = (parseInt(code[3], 16) << 4) | parseInt(code[4], 16);
    return ("0" + b1.toString(16)).slice(-2) + " " + ("0" + b2.toString(16)).slice(-2);
  }

  function decodeVin(raw) {
    var tokens = raw.replace(/:/g, " ").split(/\s+/).filter(function (t) { return /^[0-9A-Fa-f]{2}$/.test(t); });
    var chars = [];
    for (var i = 0; i < tokens.length; i++) {
      var b = parseInt(tokens[i], 16);
      if (b >= 48 && b <= 90) chars.push(String.fromCharCode(b));
    }
    var m = chars.join("").match(/[A-HJ-NPR-Z0-9]{17}/);
    return m ? m[0] : "";
  }

  function decodeAsciiPayload(raw, modeByte) {
    var bytes = raw.replace(/:/g, " ").split(/\s+/)
      .filter(function (t) { return /^[0-9A-Fa-f]{2}$/.test(t); })
      .map(function (t) { return parseInt(t, 16); });
    var idx = bytes.indexOf(modeByte);
    if (idx < 0) return "";
    var chars = [];
    for (var i = idx + 2; i < bytes.length; i++) {
      var b = bytes[i];
      if (b >= 32 && b <= 126) chars.push(String.fromCharCode(b));
    }
    return chars.join("").trim();
  }

  function decodeDtcBytes(b1, b2) {
    var prefixes = ["P", "C", "B", "U"];
    var p = prefixes[(b1 >> 6) & 0x03];
    var d1 = (b1 >> 4) & 0x03;
    var d2 = b1 & 0x0F;
    var d3 = (b2 >> 4) & 0x0F;
    var d4 = b2 & 0x0F;
    var code = p + d1 + d2.toString(16).toUpperCase() + d3.toString(16).toUpperCase() + d4.toString(16).toUpperCase();
    return code === "P0000" ? null : code;
  }

  function parseDtcList(raw, headerByte) {
    var bytes = raw.replace(/:/g, " ").split(/\s+/)
      .filter(function (t) { return /^[0-9A-Fa-f]{2}$/.test(t); })
      .map(function (t) { return parseInt(t, 16); });
    var idx = bytes.indexOf(headerByte);
    if (idx < 0) return [];
    var out = [];
    for (var i = idx + 1; i + 1 < bytes.length; i += 2) {
      var code = decodeDtcBytes(bytes[i], bytes[i + 1]);
      if (code && out.indexOf(code) < 0) out.push(code);
    }
    return out;
  }

  function parsePidBytes(raw, pidHex, modeByte) {
    if (modeByte === undefined) modeByte = 0x41;
    var tokens = raw.replace(/:/g, " ").split(/\s+/)
      .filter(function (t) { return /^[0-9A-Fa-f]{2}$/.test(t); })
      .map(function (t) { return parseInt(t, 16); });
    var targetPid = parseInt(pidHex, 16);
    for (var i = 0; i + 1 < tokens.length; i++) {
      if (tokens[i] === modeByte && tokens[i + 1] === targetPid) {
        return tokens.slice(i + 2);
      }
    }
    return null;
  }

  async function identifyVehicle(protoCode) {
    if (protoCode === undefined) protoCode = "0";
    log("Инициализация ELM327...");
    var ver = await sendObd("ATZ", 2500);
    setStatus(true, false, ver || "ELM327 OK", "Поиск ЭБУ...");
    await sendObd("ATE0", 1000);
    await sendObd("ATL0", 1000);
    await sendObd("ATH1", 1000);
    await sendObd("ATSP" + protoCode, 1000);

    var volt = await sendObd("ATRV", 1500);
    var raw0100 = await sendObd("0100", 3500);
    var proto = await sendObd("ATDP", 1500);
    $("protoVal").textContent = (proto || "Авто") + " • " + (volt || "—");
    setStatus(true, true, "Подключено", proto || "CAN / OBD-II");

    var matches = raw0100.match(/7E[8-F]/gi) || [];
    var ecuMatches = [];
    for (var m = 0; m < matches.length; m++) {
      var up = matches[m].toUpperCase();
      if (ecuMatches.indexOf(up) < 0) ecuMatches.push(up);
    }
    var ecuNames = ecuMatches.map(function (id) {
      if (id === "7E8") return "7E8 (Двигатель)";
      if (id === "7E9") return "7E9 (Трансмиссия)";
      return id;
    });
    $("ecuVal").textContent = ecuNames.length ? ecuNames.join(", ") : "Стандартный ЭБУ";

    await sendObd("ATH0", 1000);

    var rawVin = await sendObd("0902", 3500);
    var vin = decodeVin(rawVin);

    var rawCalid = await sendObd("0904", 2500);
    var calid = decodeAsciiPayload(rawCalid, 0x49);
    var rawCvn = await sendObd("0906", 2500);
    var cvnBytes = parsePidBytes(rawCvn, "06", 0x49);
    var cvn = cvnBytes && cvnBytes.length >= 4
      ? cvnBytes.slice(1, 5).map(function (b) { return ("0" + b.toString(16).toUpperCase()).slice(-2); }).join("")
      : "";
    $("calidVal").textContent = (calid || "—") + " / " + (cvn || "—");

    if (simMode) {
      var prof = SIM_PROFILES[$("simProfile").value];
      var hint = lookupCarProfile(prof.vin);
      $("vinVal").textContent = prof.vin;
      $("vinCheckVal").textContent = verifyVinChecksum(prof.vin);
      $("makeVal").textContent = prof.make;
      $("modelVal").textContent = hint ? hint.model : prof.make;
      $("refNormVal").textContent = hint ? hint.norms : "ХХ: 700–850 об/мин • LTFT: ±6%";
      $("weakSpotsVal").textContent = hint ? hint.weak : "Стандартная диагностика";
      $("calidVal").textContent = prof.calid + " / " + prof.cvn;
      $("ecuVal").textContent = prof.ecus;
      $("carBadge").textContent = prof.make + " • " + prof.vin;
      saveToGarage({ vin: prof.vin, make: prof.make, year: YEAR_CODES[prof.vin[9]] || "" });
      return;
    }

    if (vin) {
      var wmi = vin.substring(0, 3);
      var make = WMI_MAP[wmi] || ("Производитель WMI: " + wmi);
      var year = YEAR_CODES[vin[9]] || "";
      var hint2 = lookupCarProfile(vin);
      $("vinVal").textContent = vin;
      $("vinCheckVal").textContent = verifyVinChecksum(vin);
      $("makeVal").textContent = make + (year ? " (" + year + ")" : "");
      $("modelVal").textContent = hint2 ? hint2.model : ("VDS: " + vin.substring(3, 9));
      $("refNormVal").textContent = hint2 ? hint2.norms : "ХХ: 680–850 об/мин • MAP: 28–38 кПа • LTFT: ±7%";
      $("weakSpotsVal").textContent = hint2 ? hint2.weak : "Нажмите «Уточнить по VIN»";
      $("carBadge").textContent = (hint2 ? hint2.model.split("(")[0].trim() : make) + " • " + vin;
      saveToGarage({ vin: vin, make: make, year: year });
    } else {
      $("vinVal").textContent = "Не отдаётся ЭБУ";
      $("vinCheckVal").textContent = "—";
      $("makeVal").textContent = "Стандарт OBD-II / EOBD";
      $("modelVal").textContent = proto || "—";
      $("refNormVal").textContent = "ХХ: 680–850 об/мин • LTFT: ±7%";
      $("weakSpotsVal").textContent = "—";
      $("carBadge").textContent = "Подключено • " + (proto || "OBD-II");
    }
  }

  $("mainConnectBtn").addEventListener("click", async function () {
    var mode = $("modeSelect").value;
    try {
      $("mainConnectBtn").disabled = true;
      $("mainConnectBtn").textContent = "Подключение...";
      if (mode === "sim") {
        simMode = true;
        simTick = 0;
        connected = true;
      } else {
        simMode = false;
        if (!hasNative) throw new Error("Установите собранный APK на телефон");
        var target = mode === "wifi" ? $("wifiAddr").value.trim() : $("deviceSelect").value;
        if (!target) {
          throw new Error("Сначала выберите ваш ELM327 из списка выше (или нажмите «Найти»)");
        }
        var extra = mode === "usb" ? $("usbBaud").value : "";
        var res = JSON.parse(window.AndroidObd.connect(mode, target, extra));
        if (!res.ok) throw new Error(res.error || "Не удалось подключиться к ELM327");
        connected = true;
      }
      $("mainConnectBtn").classList.add("hidden");
      $("mainDisconnectBtn").classList.remove("hidden");
      await identifyVehicle($("protocolSelect").value);
      startPolling();
      showMsg("Подключено! Можно открывать любые разделы.");
    } catch (e) {
      connected = false;
      setStatus(false, false, "Ошибка", "Нет связи");
      log("ОШИБКА: " + e.message);
      showMsg(e.message);
    } finally {
      $("mainConnectBtn").disabled = false;
      $("mainConnectBtn").textContent = "Подключить";
    }
  });

  $("mainDisconnectBtn").addEventListener("click", function () {
    stopPolling();
    if (hasNative && !simMode) window.AndroidObd.disconnect();
    connected = false;
    simMode = false;
    setStatus(false, false, "Отключено", "Нет связи");
    $("mainDisconnectBtn").classList.add("hidden");
    $("mainConnectBtn").classList.remove("hidden");
    $("alertBanner").classList.add("hidden");
    showMsg("Сканер отключён.");
  });

  $("reinitElmBtn").addEventListener("click", async function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    try {
      await identifyVehicle($("protocolSelect").value);
      showMsg("Адаптер перезапущен.");
    } catch (e) {
      showMsg("Ошибка: " + e.message);
    }
  });

  $("applyProtoBtn").addEventListener("click", async function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    try {
      await identifyVehicle($("protocolSelect").value);
      showMsg("Протокол применён.");
    } catch (e) {
      showMsg("Ошибка протокола: " + e.message);
    }
  });

  $("pingElmBtn").addEventListener("click", async function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    var t0 = performance.now();
    await sendObd("0100", 1500);
    var ms = Math.round(performance.now() - t0);
    $("pingBadge").textContent = "Отклик: " + ms + " мс";
    showMsg("Скорость отклика ELM327 + ЭБУ: " + ms + " мс");
  });

  $("vpicBtn").addEventListener("click", async function () {
    var vin = $("vinVal").textContent.trim();
    if (!vin || vin.length !== 17) return showMsg("Сначала подключитесь к авто и считайте VIN");
    try {
      $("vpicBtn").disabled = true;
      var resp = await fetch("https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/" + vin + "?format=json");
      var data = await resp.json();
      var item = data && data.Results && data.Results[0];
      if (item && item.Make) {
        $("makeVal").textContent = item.Make + " " + (item.ModelYear || "");
        $("modelVal").textContent = ((item.Model || "") + " " + (item.DisplacementL ? item.DisplacementL + "L" : "") + " " + (item.FuelTypePrimary || "")).trim();
        $("carBadge").textContent = item.Make + " " + (item.Model || "") + " • " + vin;
      } else {
        showMsg("В базе NHTSA vPIC нет записи для этого VIN.");
      }
    } catch (e) {
      showMsg("Ошибка запроса: " + e.message);
    } finally {
      $("vpicBtn").disabled = false;
    }
  });

  $("atSendBtn").addEventListener("click", async function () {
    var cmd = $("atInput").value.trim();
    if (!cmd) return;
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    try {
      log("TX: " + cmd);
      var out = await sendObd(cmd, 2500);
      log("RX: " + (out || "<пусто>"));
    } catch (e) {
      log("ERR: " + e.message);
    }
  });

  function checkAlerts() {
    var maxCool = Number($("thrCoolant").value) || 103;
    var minVolt = Number($("thrVolt").value) || 13.2;
    var maxTrim = Number($("thrTrim").value) || 14;
    var maxRpm = Number($("thrRpm").value) || 6200;

    var warnings = [];
    var cool = latestValues["05"];
    var volt = latestValues["42"];
    var stft = latestValues["06"];
    var ltft = latestValues["07"];
    var rpm = latestValues["0C"];

    if (cool !== undefined && cool >= maxCool) warnings.push("Перегрев двигателя: " + cool + "°C!");
    if (volt !== undefined && volt > 5 && volt <= minVolt) warnings.push("Низкий заряд АКБ: " + volt + " В!");
    if (stft !== undefined && Math.abs(stft) >= maxTrim) warnings.push("Коррекция STFT: " + stft + "%!");
    if (ltft !== undefined && Math.abs(ltft) >= maxTrim) warnings.push("Коррекция LTFT: " + ltft + "%!");
    if (rpm !== undefined && rpm >= maxRpm) warnings.push("Высокие обороты: " + rpm + "!");

    var banner = $("alertBanner");
    if (warnings.length) {
      banner.textContent = "ВНИМАНИЕ: " + warnings.join(" • ");
      banner.classList.remove("hidden");
      var now = Date.now();
      if ($("alertSoundToggle").checked && hasNative && now - lastBeepTime > 5000) {
        lastBeepTime = now;
        window.AndroidObd.playAlertBeep();
      }
    } else {
      banner.classList.add("hidden");
    }
  }

  function setArc(id, value, min, max) {
    var el = $(id);
    if (!el) return;
    var clamped = Math.max(min, Math.min(max, value));
    var ratio = (clamped - min) / (max - min);
    var offset = 201 * (1 - ratio);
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

  function updateMisfireDashboard() {
    var rpm = latestValues["0C"];
    var volt = latestValues["42"];
    var stft = latestValues["06"];
    var ltft = latestValues["07"];
    var map = latestValues["0B"];
    var maf = latestValues["10"];
    var o2b1 = latestValues["14"];
    var o2b2 = latestValues["15"];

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

    var vBox = $("mixtureVerdict");
    if (ltft !== undefined || stft !== undefined) {
      var sumTrim = (Number(stft) || 0) + (Number(ltft) || 0);
      if (sumTrim > 12) {
        vBox.className = "cs-verdict warn mt";
        vBox.textContent = "Смесь бедная (коррекция +" + sumTrim.toFixed(1) + "%). Возможен подсос воздуха во впуске или слабое давление топлива.";
      } else if (sumTrim < -12) {
        vBox.className = "cs-verdict warn mt";
        vBox.textContent = "Смесь богатая (коррекция " + sumTrim.toFixed(1) + "%). Проверьте ДМРВ, форсунки или первый датчик кислорода.";
      } else {
        vBox.className = "cs-verdict ok mt";
        vBox.textContent = "Топливная смесь в норме (суммарная коррекция " + sumTrim.toFixed(1) + "%).";
      }
    }
  }

  $("refreshCylBtn").addEventListener("click", async function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    var tids = ["A2", "A3", "A4", "A5"];
    for (var i = 0; i < 4; i++) {
      try {
        var raw = await sendObd("06" + tids[i], 1000);
        var bytes = parsePidBytes(raw, tids[i], 0x46);
        var count = bytes && bytes.length >= 3 ? (bytes[1]*256 + bytes[2]) : 0;
        $("cyl" + (i + 1)).textContent = count;
      } catch (e) {
        $("cyl" + (i + 1)).textContent = "Н/Д";
      }
    }
  });

  async function pollOnce() {
    if (!connected) return;
    var now = performance.now();
    var dtSec = lastPollTime ? (now - lastPollTime) / 1000 : 0.5;
    lastPollTime = now;

    var onSensorsScreen = $("screen-sensors").classList.contains("active");
    var corePids = ["0C", "0D", "05", "06", "07", "0B", "33", "10", "42", "44", "14", "15"];
    var targetPids = onSensorsScreen
      ? PIDS.filter(function (p) { return activeSensorGroup === "all" || p.group === activeSensorGroup || corePids.indexOf(p.pid) >= 0; })
      : PIDS.filter(function (p) { return corePids.indexOf(p.pid) >= 0; });

    for (var i = 0; i < targetPids.length; i++) {
      var p = targetPids[i];
      try {
        var bytes = parsePidBytes(await sendObd("01" + p.pid, 600, 0), p.pid);
        if (bytes && bytes.length >= 1) {
          var val = p.fn(bytes);
          latestValues[p.pid] = Number(val);
          var el = $("val_pid_" + p.pid);
          if (el) el.innerHTML = val + ' <small style="font-size:11px;color:#90a4ae;">' + p.unit + '</small>';
        }
      } catch (e) {}
    }

    for (var j = 0; j < customPids.length; j++) {
      var cp = customPids[j];
      try {
        var raw = await sendObd(cp.cmd, 650, 0);
        var tokens = raw.replace(/:/g, " ").split(/\s+/)
          .filter(function (t) { return /^[0-9A-Fa-f]{2}$/.test(t); })
          .map(function (t) { return parseInt(t, 16); });
        if (tokens.length >= 3) {
          var A = tokens[2] || 0, B = tokens[3] || 0, C = tokens[4] || 0, D = tokens[5] || 0;
          var fn = new Function("A", "B", "C", "D", "return (" + cp.formula + ");");
          var res = fn(A, B, C, D);
          var el2 = document.getElementById("cp_val_" + cp.id);
          if (el2) el2.textContent = (Number.isFinite(res) ? Number(res).toFixed(1) : res) + " " + cp.unit;
        }
      } catch (e) {}
    }

    var mapKpa = latestValues["0B"] || 0;
    var baroKpa = latestValues["33"] || 100;
    var boostBar = (mapKpa - baroKpa) / 100;

    var lambda = latestValues["44"] || 1.0;
    $("cAfr").textContent = (lambda * 14.7).toFixed(1) + " : 1";

    var maf = latestValues["10"] || 0;
    var fuelLh = maf > 0 ? (maf * 3600) / (14.7 * 745) : 0;
    $("cFuelH").textContent = fuelLh.toFixed(1) + " л/ч";

    var speed = latestValues["0D"] || 0;
    $("cFuel100").textContent = speed > 4 ? ((fuelLh / speed) * 100).toFixed(1) + " л" : "—";

    if (speed > 0 && dtSec > 0 && dtSec < 5) {
      tripDistKm += (speed * dtSec) / 3600;
      tripFuelL += (fuelLh * dtSec) / 3600;
      $("tripDistVal").textContent = tripDistKm.toFixed(2) + " км";
      $("tripFuelVal").textContent = tripFuelL.toFixed(3) + " л";
      $("tripAvgVal").textContent = tripDistKm > 0.05 ? ((tripFuelL / tripDistKm) * 100).toFixed(1) + " л/100 км" : "0.0 л/100 км";
    }

    var rpm = latestValues["0C"] || 0;
    updateGauges(rpm, speed, latestValues["05"], boostBar, latestValues["42"]);
    pushChart(rpm);
    updateAccel(speed);
    updateMisfireDashboard();
    checkAlerts();

    telemetryLog.push({
      time: new Date().toISOString(),
      rpm: rpm,
      speed: speed,
      coolant: latestValues["05"] !== undefined ? latestValues["05"] : "",
      map: mapKpa,
      maf: maf,
      stft: latestValues["06"] !== undefined ? latestValues["06"] : "",
      ltft: latestValues["07"] !== undefined ? latestValues["07"] : "",
      fuelLh: fuelLh.toFixed(2)
    });
    $("logCountVal").textContent = telemetryLog.length;
  }

  function startPolling() {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    if (pollTimer) return;
    lastPollTime = performance.now();
    var btns = ["dashPollBtn", "sensorsPollBtn", "misfirePollBtn"];
    for (var i = 0; i < btns.length; i++) {
      $(btns[i]).textContent = "Пауза";
      $(btns[i]).classList.remove("primary");
      $(btns[i]).classList.add("danger");
    }
    pollTimer = setInterval(pollOnce, 450);
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    var btns = ["dashPollBtn", "sensorsPollBtn", "misfirePollBtn"];
    for (var i = 0; i < btns.length; i++) {
      $(btns[i]).textContent = "Старт";
      $(btns[i]).classList.remove("danger");
      $(btns[i]).classList.add("primary");
    }
  }

  ["dashPollBtn", "sensorsPollBtn", "misfirePollBtn"].forEach(function (id) {
    $(id).addEventListener("click", function () {
      if (pollTimer) stopPolling();
      else startPolling();
    });
  });

  function pushChart(rpm) {
    rpmHistory.push(rpm);
    if (rpmHistory.length > 50) rpmHistory.shift();
    var canvas = $("rpmChart");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var w = canvas.width = canvas.clientWidth || 320;
    var h = canvas.height = 125;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "#2196f3";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (var idx = 0; idx < rpmHistory.length; idx++) {
      var x = (idx / 49) * w;
      var y = h - (Math.min(7000, rpmHistory[idx]) / 7000) * (h - 16) - 8;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function renderCustomPids() {
    var box = $("customPidList");
    box.innerHTML = customPids.map(function (cp) {
      return '<div class="cs-sensor-row"><div><div class="cs-s-name">' + cp.name + '</div><div class="cs-s-sub">' + cp.cmd + '</div></div><div class="cs-s-val" id="cp_val_' + cp.id + '">— ' + cp.unit + '</div></div>';
    }).join("");
  }

  $("addCustomPidBtn").addEventListener("click", function () {
    var name = $("cpName").value.trim();
    var cmd = $("cpCmd").value.trim().toUpperCase();
    var formula = $("cpFormula").value.trim();
    var unit = $("cpUnit").value.trim() || "";
    if (!name || !cmd || !formula) return showMsg("Заполните название, команду и формулу");
    customPids.push({ id: Date.now(), name: name, cmd: cmd, formula: formula, unit: unit });
    safeSetStorage("autopulse_custom_pids", JSON.stringify(customPids));
    renderCustomPids();
    $("cpName").value = "";
    $("cpCmd").value = "";
    $("cpFormula").value = "";
  });

  // --- DTC & FREEZE FRAME ---
  $("readDtcBtn").addEventListener("click", async function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    try {
      var stored = parseDtcList(await sendObd("03", 2500), 0x43);
      var pending = parseDtcList(await sendObd("07", 2500), 0x47);
      var permanent = parseDtcList(await sendObd("0A", 2500), 0x4A);
      var list = $("dtcList");
      list.innerHTML = "";
      var total = stored.length + pending.length + permanent.length;
      $("dtcSummary").textContent = total
        ? "Найдено ошибок: " + total + " (Активных: " + stored.length + ", Ожидаемых: " + pending.length + ", Нестираемых: " + permanent.length + ")"
        : "Ошибок в памяти ЭБУ не обнаружено — всё чисто!";

      stored.forEach(function (c) { renderDtc(c, "Активная ошибка (Mode 03)", ""); });
      pending.forEach(function (c) { renderDtc(c, "Ожидаемая ошибка (Mode 07)", "pending"); });
      permanent.forEach(function (c) { renderDtc(c, "Нестираемая ошибка (Mode 0A)", "permanent"); });
    } catch (e) {
      showMsg("Ошибка чтения: " + e.message);
    }
  });

  function renderDtc(code, status, cls) {
    var div = document.createElement("div");
    div.className = "dtc-item " + cls;
    var desc = DTC_DB[code] || "Заводской код производителя";
    div.innerHTML = '<div class="dtc-code">' + code + ' • ' + status + '</div><div class="dtc-desc">' + desc + '</div>';
    $("dtcList").appendChild(div);
  }

  $("clearDtcBtn").addEventListener("click", async function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    try {
      await sendObd("04", 2500);
      $("dtcList").innerHTML = "";
      $("dtcSummary").textContent = "Ошибки сброшены, Check Engine погашен.";
      showMsg("Ошибки сброшены.");
    } catch (e) {
      showMsg("Ошибка сброса: " + e.message);
    }
  });

  $("readFreezeBtn").addEventListener("click", async function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    try {
      var bRpm = parsePidBytes(await sendObd("020C00", 1500), "0C", 0x42);
      var bCool = parsePidBytes(await sendObd("020500", 1500), "05", 0x42);
      var bSpd = parsePidBytes(await sendObd("020D00", 1500), "0D", 0x42);
      var bLoad = parsePidBytes(await sendObd("020400", 1500), "04", 0x42);
      if (!bRpm && !bCool && !bSpd) {
        $("freezeBox").innerHTML = "<div class='cs-hint-text'>Стоп-кадр пуст (ошибок не фиксировалось).</div>";
        return;
      }
      var rpm = bRpm && bRpm.length >= 3 ? Math.round((bRpm[1]*256 + bRpm[2])/4) : "—";
      var cool = bCool && bCool.length >= 2 ? (bCool[1] - 40) + " °C" : "—";
      var spd = bSpd && bSpd.length >= 2 ? bSpd[1] + " км/ч" : "—";
      var load = bLoad && bLoad.length >= 2 ? Math.round(bLoad[1]*100/255) + " %" : "—";
      $("freezeBox").innerHTML =
        '<div class="cs-kv"><span>Обороты при сбое:</span><strong>' + rpm + ' об/мин</strong></div>' +
        '<div class="cs-kv"><span>Скорость авто:</span><strong>' + spd + '</strong></div>' +
        '<div class="cs-kv"><span>Температура ОЖ:</span><strong>' + cool + '</strong></div>' +
        '<div class="cs-kv"><span>Нагрузка на мотор:</span><strong>' + load + '</strong></div>';
    } catch (e) {
      showMsg("Ошибка чтения стоп-кадра: " + e.message);
    }
  });

  // --- PRE-PURCHASE CHECKLIST ---
  $("runInspectBtn").addEventListener("click", async function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    try {
      var b01 = parsePidBytes(await sendObd("0101", 2000), "01");
      var milOn = b01 ? (b01[0] & 0x80) !== 0 : false;
      var dtcCnt = b01 ? (b01[0] & 0x7F) : 0;
      var incompleteMonitors = b01 && b01.length >= 4 ? b01[3] : 0;

      var b31 = parsePidBytes(await sendObd("0131", 2000), "31");
      var kmClear = b31 && b31.length >= 2 ? (b31[0]*256 + b31[1]) : null;

      var b30 = parsePidBytes(await sendObd("0130", 2000), "30");
      var warmups = b30 && b30.length >= 1 ? b30[0] : null;

      var stored = parseDtcList(await sendObd("03", 2000), 0x43);
      var pending = parseDtcList(await sendObd("07", 2000), 0x47);
      var permDtcs = parseDtcList(await sendObd("0A", 2000), 0x4A);

      var bLtft = parsePidBytes(await sendObd("0107", 2000), "07");
      var ltft = bLtft ? ((bLtft[0] - 128) * 100 / 128) : 0;

      var redFlags = [];
      if (milOn || stored.length) redFlags.push("Горит Check Engine / есть активные ошибки (" + (stored.join(", ") || dtcCnt) + ")");
      if (permDtcs.length) redFlags.push("В памяти висят нестираемые ошибки: " + permDtcs.join(", "));
      if ((kmClear !== null && kmClear < 100) || (warmups !== null && warmups < 5)) {
        redFlags.push("Ошибки сбрасывали прямо перед продажей (" + (kmClear !== null ? kmClear : "?") + " км / " + (warmups !== null ? warmups : "?") + " прогревов назад)!");
      }
      if (incompleteMonitors) redFlags.push("Не завершены тесты экологии (вероятно, недавно снимали клемму АКБ)");
      if (pending.length) redFlags.push("Есть скрытые ожидаемые ошибки: " + pending.join(", "));
      if (Math.abs(ltft) > 8) redFlags.push("Отклонение топливной коррекции LTFT: " + ltft.toFixed(1) + "%");

      var vBox = $("inspectVerdict");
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

      $("inspectResult").innerHTML =
        '<div class="cs-kv"><span>Лампа Check Engine:</span><span class="' + (milOn ? "badge-bad" : "badge-ok") + '">' + (milOn ? "ГОРИТ (" + dtcCnt + ")" : "Погашена") + '</span></div>' +
        '<div class="cs-kv"><span>Пробег после сброса ошибок:</span><strong>' + (kmClear !== null ? kmClear + " км" : "Н/Д") + '</strong></div>' +
        '<div class="cs-kv"><span>Прогревов после сброса:</span><strong>' + (warmups !== null ? warmups : "Н/Д") + '</strong></div>' +
        '<div class="cs-kv"><span>Готовность систем (I/M):</span><span class="' + (incompleteMonitors ? "badge-warn" : "badge-ok") + '">' + (incompleteMonitors ? "Не завершены" : "Готовы") + '</span></div>' +
        '<div class="cs-kv"><span>Нестираемые коды (0A):</span><span class="' + (permDtcs.length ? "badge-bad" : "badge-ok") + '">' + (permDtcs.length ? permDtcs.join(", ") : "Нет") + '</span></div>' +
        '<div class="cs-kv"><span>Долгая коррекция смеси (LTFT):</span><span class="' + (Math.abs(ltft) <= 8 ? "badge-ok" : "badge-warn") + '">' + ltft.toFixed(1) + '%</span></div>';

      lastInspectionReport = [
        "ОТЧЁТ ОСМОТРА АВТОМОБИЛЯ (Car Scanner OBD2)",
        "Дата: " + new Date().toLocaleString("ru-RU"),
        "Авто: " + $("makeVal").textContent + " — " + $("modelVal").textContent,
        "VIN: " + $("vinVal").textContent,
        "Check Engine: " + (milOn ? "ГОРИТ" : "Погашена") + " | Пробег после сброса: " + (kmClear !== null ? kmClear : "Н/Д") + " км | Прогревов: " + (warmups !== null ? warmups : "Н/Д"),
        "Ошибки: " + (stored.join(", ") || "нет") + " | Ожидаемые: " + (pending.join(", ") || "нет") + " | Нестираемые: " + (permDtcs.join(", ") || "нет"),
        "LTFT: " + ltft.toFixed(1) + "%",
        redFlags.length ? "Замечания:\n- " + redFlags.join("\n- ") : "Вердикт: замечаний не выявлено."
      ].join("\n");
      $("saveBuyReportBtn").classList.remove("hidden");
    } catch (e) {
      showMsg("Ошибка проверки: " + e.message);
    }
  });

  $("saveBuyReportBtn").addEventListener("click", function () {
    if (!lastInspectionReport) return;
    if (hasNative) {
      var res = JSON.parse(window.AndroidObd.saveExportFile("inspection_" + Date.now() + ".txt", "text/plain", lastInspectionReport));
      if (res.ok) showMsg("Отчёт сохранён: " + res.path);
      else showMsg("Ошибка сохранения: " + res.error);
    }
  });

  async function captureSnapshot(label) {
    if (!connected) throw new Error("Сначала нажмите «Подключить»");
    var bRpm = parsePidBytes(await sendObd("010C", 1000), "0C");
    var bStft = parsePidBytes(await sendObd("0106", 1000), "06");
    var bLtft = parsePidBytes(await sendObd("0107", 1000), "07");
    var bMap = parsePidBytes(await sendObd("010B", 1000), "0B");
    var dtcs = parseDtcList(await sendObd("03", 1500), 0x43);
    return {
      label: label,
      time: new Date().toLocaleTimeString("ru-RU"),
      rpm: bRpm && bRpm.length >= 2 ? Math.round((bRpm[0]*256 + bRpm[1])/4) : 0,
      stft: bStft ? Number(((bStft[0]-128)*100/128).toFixed(1)) : 0,
      ltft: bLtft ? Number(((bLtft[0]-128)*100/128).toFixed(1)) : 0,
      map: bMap ? bMap[0] : 0,
      dtcs: dtcs
    };
  }

  function renderCompare() {
    var box = $("compareBox");
    if (!snapBefore && !snapAfter) return;
    if (snapBefore && !snapAfter) {
      box.innerHTML = "Снимок «ДО» (" + snapBefore.time + ") записан: ХХ " + snapBefore.rpm + " об/мин, STFT " + snapBefore.stft + "%, LTFT " + snapBefore.ltft + "%, MAP " + snapBefore.map + " кПа. Теперь нажмите «Записать ПОСЛЕ».";
      return;
    }
    if (!snapBefore && snapAfter) {
      box.innerHTML = "Снимок «ПОСЛЕ» (" + snapAfter.time + ") записан. Сделайте также «Записать ДО».";
      return;
    }
    var dLtft = (snapAfter.ltft - snapBefore.ltft).toFixed(1);
    var dStft = (snapAfter.stft - snapBefore.stft).toFixed(1);
    box.innerHTML =
      '<div class="cs-kv"><span>Обороты (До → После):</span><strong>' + snapBefore.rpm + ' → ' + snapAfter.rpm + ' об/мин</strong></div>' +
      '<div class="cs-kv"><span>Быстрая коррекция STFT:</span><strong>' + snapBefore.stft + '% → ' + snapAfter.stft + '% (' + (dStft >= 0 ? "+"+dStft : dStft) + '%)</strong></div>' +
      '<div class="cs-kv"><span>Долгая коррекция LTFT:</span><strong>' + snapBefore.ltft + '% → ' + snapAfter.ltft + '% (' + (dLtft >= 0 ? "+"+dLtft : dLtft) + '%)</strong></div>' +
      '<div class="cs-kv"><span>Давление впуска MAP:</span><strong>' + snapBefore.map + ' → ' + snapAfter.map + ' кПа</strong></div>' +
      '<div class="cs-kv"><span>Ошибки (До → После):</span><strong>' + (snapBefore.dtcs.join(", ") || "нет") + ' → ' + (snapAfter.dtcs.join(", ") || "нет") + '</strong></div>';
  }

  $("snapBeforeBtn").addEventListener("click", async function () {
    try { snapBefore = await captureSnapshot("ДО"); renderCompare(); } catch (e) { showMsg(e.message); }
  });
  $("snapAfterBtn").addEventListener("click", async function () {
    try { snapAfter = await captureSnapshot("ПОСЛЕ"); renderCompare(); } catch (e) { showMsg(e.message); }
  });

  function updateAccel(speed) {
    $("accelSpeed").textContent = speed + " км/ч";
    var now = performance.now();

    if (accelState === "armed") {
      var mode = $("dragTargetSelect").value;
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
      var elapsedSec = (now - accelStartMs) / 1000;
      var stepSec = (now - lastAccelStepMs) / 1000;
      lastAccelStepMs = now;
      distRunMeters += (speed / 3.6) * stepSec;

      $("accelTimer").textContent = elapsedSec.toFixed(2) + " с";

      if (t60 === null && speed >= 60) t60 = elapsedSec;
      if (speed >= 60 && start60_100Ms === null) start60_100Ms = now;
      if (t100 === null && speed >= 100) {
        t100 = elapsedSec;
        if (start60_100Ms !== null) t60_100 = (now - start60_100Ms) / 1000;
        var mass = Number($("carMassInput").value) || 1380;
        var vMs = 100 / 3.6;
        var avgPowerW = (0.5 * mass * vMs * vMs) / t100;
        var hp = Math.round((avgPowerW / 735.5) * 1.18);
        $("accelPower").textContent = "Расчётная мощность: ~" + hp + " л.с.";
      }
      if (t402 === null && distRunMeters >= 402) t402 = elapsedSec;

      $("accelSplits").textContent =
        "0–60: " + (t60 ? t60.toFixed(2)+"с" : "—") + " • " +
        "0–100: " + (t100 ? t100.toFixed(2)+"с" : "—") + " • " +
        "60–100: " + (t60_100 ? t60_100.toFixed(2)+"с" : "—") + " • " +
        "402м: " + (t402 ? t402.toFixed(2)+"с" : Math.round(distRunMeters)+"м");

      var target = $("dragTargetSelect").value;
      if ((target === "60" && t60 !== null) ||
          (target === "60_100" && speed >= 100) ||
          (target === "100" && t100 !== null && t402 !== null)) {
        accelState = "done";
        $("accelStatus").textContent = "Замер завершён!";
      }
    }
  }

  $("accelArmBtn").addEventListener("click", function () {
    if (!connected) return showMsg("Сначала нажмите «Подключить»");
    t60 = t100 = t60_100 = t402 = start60_100Ms = null;
    distRunMeters = 0;
    accelState = "armed";
    $("accelTimer").textContent = "0.00 с";
    $("accelStatus").textContent = "Готово! Начинайте разгон...";
    startPolling();
  });

  $("accelResetBtn").addEventListener("click", function () {
    accelState = "idle";
    t60 = t100 = t60_100 = t402 = start60_100Ms = null;
    $("accelTimer").textContent = "0.00 с";
    $("accelSplits").textContent = "0–60: — • 0–100: — • 60–100: — • 402м: —";
    $("accelStatus").textContent = "Нажмите «Готов к старту» и начинайте разгон";
  });

  $("exportCsvBtn").addEventListener("click", function () {
    if (!telemetryLog.length) return showMsg("Сначала подключитесь к авто, чтобы записались данные");
    var header = "time,rpm,speed_kmh,coolant_c,map_kpa,maf_gs,stft_pct,ltft_pct,fuel_lh\n";
    var rows = telemetryLog.map(function (r) {
      return [r.time, r.rpm, r.speed, r.coolant, r.map, r.maf, r.stft, r.ltft, r.fuelLh].join(",");
    }).join("\n");
    var fname = "carscanner_" + Date.now() + ".csv";
    if (hasNative) {
      var res = JSON.parse(window.AndroidObd.saveExportFile(fname, "text/csv", header + rows));
      if (res.ok) showMsg("CSV сохранён: " + res.path);
      else showMsg("Ошибка сохранения: " + res.error);
    }
  });

  $("shareReportBtn").addEventListener("click", function () {
    var report = [
      "Отчёт диагностики Car Scanner OBD2",
      "Авто: " + $("makeVal").textContent + " — " + $("modelVal").textContent,
      "VIN: " + $("vinVal").textContent,
      "Ошибки: " + $("dtcSummary").textContent,
      "Поездка: " + $("tripDistVal").textContent + ", расход " + $("tripAvgVal").textContent
    ].join("\n");
    if (hasNative) window.AndroidObd.shareText("Отчёт диагностики OBD2", report);
    else showMsg(report);
  });

  // Init
  buildSensorList();
  renderDictionary();
  renderGarage();
  renderCustomPids();
  updateModeUI();
})();
