const labels = {
  "config": {
    "targetTemp": [
      "目標庫溫",
      "°C"
    ],
    "controlTemp": [
      "庫溫回差",
      "°C"
    ],
    "eev_opening": [
      "EEV 初始開度",
      "步"
    ],
    "Max_CompressorSpeed": [
      "壓縮機最高轉速",
      "RPS"
    ],
    "Min_CompressorSpeed": [
      "壓縮機最低轉速",
      "RPS"
    ],
    "CompTimeDelay": [
      "排氣保護調整間隔",
      "分鐘"
    ],
    "defrostInterval": [
      "除霜間隔",
      "小時"
    ],
    "defrostCompressorSpeed": [
      "除霜壓縮機轉速",
      "RPS"
    ],
    "defrostT1": [
      "除霜最長時間",
      "分鐘"
    ],
    "DEFROST_HEATER": [
      "除霜停止溫度",
      "°C"
    ],
    "defrostT2": [
      "滴水時間",
      "分鐘"
    ],
    "EEVMax": [
      "EEV 最大開度",
      "步"
    ],
    "EEVStep": [
      "EEV 調整步數",
      "步"
    ],
    "EEVTimeDelay": [
      "EEV 調整間隔",
      "分鐘"
    ],
    "CpSpeedMode": [
      "控制模式：0變頻／1固定追溫／2固定／3熱負載",
      ""
    ],
    "Fix_CompressorSpeed": [
      "固定壓縮機轉速",
      "RPS"
    ],
    "Fix_eevOpening": [
      "固定 EEV 開度",
      "步"
    ],
    "defogoffset": [
      "門框溫度校正偏移",
      "°C"
    ],
    "defogofftemp": [
      "除霧回差",
      "°C"
    ],
    "Mode_ReleaseError16": [
      "Error16：0自動／1手動",
      ""
    ],
    "Cp60TimeHold": [
      "Error16 低速維持時間",
      "分鐘"
    ],
    "SHDMin": [
      "過熱度下限",
      "°C"
    ],
    "SHDMax": [
      "過熱度上限",
      "°C"
    ],
    "aa": [
      "環境熱負載係數",
      ""
    ],
    "bb": [
      "製冷轉速係數常數項",
      ""
    ],
    "cc": [
      "製冷轉速係數溫差項",
      ""
    ],
    "dd": [
      "製冷能力常數項",
      ""
    ],
    "ee": [
      "製冷能力溫差項",
      ""
    ],
    "ff": [
      "開門固定熱負載係數",
      ""
    ],
    "gg": [
      "開門時間熱負載係數",
      ""
    ]
  },
  "modbus": {
    "count": "計數",
    "systemMode": "系統模式（1 待機、2 自動、3 除霜、4 編輯）",
    "warningCode": "告警位元",
    "errorCodeLow": "故障位元（低 16 位）",
    "errorCodeHigh": "故障位元（高 16 位）",
    "powerCommand": "開關機",
    "targetTemperature": "目標庫溫 °C",
    "raw307": "原始值（報錯碼／強制除霜，定義待確認）",
    "indoorFanState": "內風機狀態",
    "indoorFanSpeedCmd": "內風機轉速命令",
    "indoorFanSpeedFeedback": "內風機轉速回授",
    "outdoorFanState": "外風機狀態",
    "outdoorFanSpeedCmd": "外風機轉速命令",
    "outdoorFanSpeedFeedback": "外風機轉速回授",
    "compressorState": "壓縮機狀態",
    "compressorSpeedCmd": "壓縮機轉速命令",
    "compressorSpeedFeedback": "壓縮機轉速回授",
    "eevState": "EEV 狀態",
    "eevOpeningCmd": "EEV 設定開度",
    "eevOpening": "EEV 目前開度",
    "ambientTemperature": "環境溫度 °C",
    "storageTemperature1": "庫溫 1 °C",
    "storageTemperature2": "庫溫 2 °C",
    "returnAirTemperature": "回風溫度 °C",
    "evapCoilTemperature": "蒸發器溫度 °C",
    "liquidLineTemperature": "液管溫度 °C",
    "expansionValveOutTemperature": "膨脹閥出口溫度 °C",
    "cpSuctionTemperature": "吸氣溫度 °C",
    "cpDischargeTemperature": "排氣溫度 °C",
    "doorFrameTemperature": "門框溫度 °C",
    "sht30Temperature": "SHT 溫度 °C",
    "sht30Humidity": "SHT 濕度 %",
    "dewPointTemperature": "露點溫度 °C",
    "highPressure": "高壓",
    "lowPressure": "低壓",
    "doorSensor1": "門 1 原始訊號",
    "doorSensor2": "門 2 原始訊號",
    "indoorFanRelay": "內風機繼電器",
    "outdoorFanRelay": "外風機繼電器",
    "defrostRelay1": "除霜繼電器 1",
    "defrostRelay2": "除霜繼電器 2",
    "defogRelay": "除霧繼電器",
    "lightRelay1": "燈管 1 繼電器",
    "lightRelay2": "燈管 2 繼電器（原接液管電磁閥）",
    "fourWayValveRelay": "四方閥繼電器",
    "faultRelay": "故障繼電器",
    "overloadSignal": "壓縮機過載訊號",
    "upperControlStart": "上位機控制",
    "currentCompressorSpeedCmd": "壓縮機目前轉速命令",
    "compressorCommunicationSuccessRate": "壓縮機基板通訊成功率（原值）",
    "sht30CommunicationSuccessRate": "SHT 通訊成功率（原值）",
    "boardSuperheat": "I/O 板目前過熱度 K",
    "errorCode": "合併故障值（32 位元）",
    "SHD_temperature": "控制 Pico 計算過熱度 K"
  },
  "runtime": {
    "runState": "流程：0啟動／1製冷／2除霜",
    "errorCode": "控制板保護狀態",
    "eevOpening_set": "EEV 目前要求開度",
    "door_count": "本週期開門次數",
    "defrost_time": "除霜剩餘毫秒",
    "hour_def": "除霜倒數時",
    "minute_def": "除霜倒數分",
    "second_def": "除霜倒數秒",
    "Max_run_CompressorSpeed": "保護後壓縮機最高轉速",
    "FirstCool": "第一次預冷旗標",
    "f_defrost": "除霜已初始化",
    "defState": "除霜階段：0加熱／2滴水",
    "Error16_protectState": "Error16 保護狀態",
    "CpdcTempPro_CDState": "排氣保護冷卻旗標",
    "Cp_runState": "熱負載狀態：0預測／1低載／2全載",
    "door_x": "開門補償剩餘秒數",
    "topen": "累計開門時間",
    "lastDoor1": "門 1 前次狀態",
    "lastDoor2": "門 2 前次狀態",
    "first_run_heatload": "熱負載預測初始化",
    "door_open": "熱負載模式偵測到開門",
    "door_open_count": "熱負載開門次數",
    "door_x_state": "開門補償中",
    "sysTimer": "主流程計時基準 ms",
    "dataUpdateTimer": "資料更新計時基準 ms",
    "startTimer": "啟動計時 ms",
    "controlTimer": "控制計時 ms",
    "heater_start": "加熱開始時間 ms",
    "heater_end": "加熱結束時間 ms",
    "defrost_recover": "除霜恢復時間 ms",
    "defrost_start": "除霜週期起點 ms",
    "eevSetDelay": "上次調整 EEV 時間 ms",
    "outdoorFanErrorTimer": "外風機異常處理計時 ms",
    "CompSetDelay": "壓縮機調速計時 ms",
    "heatloadtimer": "熱負載預測計時 ms",
    "firstRun": "首次進入啟動流程",
    "indoorFanOn": "內風機運轉許可",
    "outdoorFanErrorDetected": "偵測到外風機異常",
    "outdoorFanStopped": "外風機已進入重啟階段",
    "lastOutdoorFanState": "外風機前次狀態",
    "outdoorFanShouldRun": "外風機運轉需求",
    "CompSetError": "最近一次壓縮機異常時間 ms",
    "lastModbusReadOk": "最近一次 Modbus 讀取成功",
    "hasModbusData": "已取得 Modbus 資料",
    "lastModbusSuccess": "最近一次成功讀取時間 ms"
  },
  "basic": [
    "controlTemp",
    "defogoffset",
    "defogofftemp",
    "defrostInterval",
    "defrostT1",
    "defrostT2",
    "targetTemp"
  ],
  "model": [
    "aa",
    "bb",
    "cc",
    "dd",
    "ee",
    "ff",
    "gg"
  ],
  "address": {
    "count": 300,
    "systemMode": 301,
    "warningCode": 302,
    "errorCodeLow": 303,
    "errorCodeHigh": 304,
    "powerCommand": 305,
    "targetTemperature": 306,
    "raw307": 307,
    "indoorFanState": 308,
    "indoorFanSpeedCmd": 309,
    "indoorFanSpeedFeedback": 310,
    "outdoorFanState": 311,
    "outdoorFanSpeedCmd": 312,
    "outdoorFanSpeedFeedback": 313,
    "compressorState": 314,
    "compressorSpeedCmd": 315,
    "compressorSpeedFeedback": 316,
    "eevState": 317,
    "eevOpeningCmd": 318,
    "eevOpening": 319,
    "ambientTemperature": 320,
    "storageTemperature1": 321,
    "storageTemperature2": 322,
    "returnAirTemperature": 323,
    "evapCoilTemperature": 324,
    "liquidLineTemperature": 325,
    "expansionValveOutTemperature": 326,
    "cpSuctionTemperature": 327,
    "cpDischargeTemperature": 328,
    "doorFrameTemperature": 329,
    "sht30Temperature": 330,
    "sht30Humidity": 331,
    "dewPointTemperature": 332,
    "highPressure": 333,
    "lowPressure": 334,
    "doorSensor1": 335,
    "doorSensor2": 336,
    "indoorFanRelay": 337,
    "outdoorFanRelay": 338,
    "defrostRelay1": 339,
    "defrostRelay2": 340,
    "defogRelay": 341,
    "lightRelay1": 342,
    "lightRelay2": 343,
    "fourWayValveRelay": 344,
    "faultRelay": 345,
    "overloadSignal": 347,
    "upperControlStart": 350,
    "currentCompressorSpeedCmd": 351,
    "compressorCommunicationSuccessRate": 352,
    "sht30CommunicationSuccessRate": 353,
    "boardSuperheat": 354,
    "errorCode": "303＋304",
    "SHD_temperature": "327−326"
  },
  "ioParams": {
    "44": "過熱度定義",
    "45": "膨脹閥驅動頻率",
    "46": "EEV 最大開度 %",
    "47": "EEV 最小開度 %",
    "51": "初始開度",
    "52": "初始開度維持時間",
    "53": "區間偵測秒數",
    "54": "過熱度控制下限 K",
    "55": "過熱度控制上限 K",
    "56": "過熱度差值 1",
    "57": "過熱度差值 2",
    "58": "過熱度差值 3",
    "59": "過熱度調整步數 1",
    "60": "過熱度調整步數 2",
    "61": "過熱度調整步數 3",
    "62": "除霜閥件開度 %",
    "63": "閥控制模式（0 手動、1 自動）",
    "64": "手動模式閥開度 %",
    "65": "最小開度模式 %",
    "202": "壓縮機控制板種類",
    "226": "壓縮機排氣高溫警報設定 °C",
    "230": "露點補償溫度 °C",
    "231": "最小除霜間隔（分）",
    "233": "除霜時間（秒）",
    "234": "結束除霜盤管溫度 °C",
    "235": "滴水時間（分）",
    "236": "全速條件溫差 °C",
    "237": "PI 區條件溫差 °C",
    "238": "關機條件溫差 °C",
    "257": "壓縮機最大轉速",
    "258": "壓縮機最小轉速",
    "259": "壓縮機全速區轉速",
    "260": "壓縮機除霜轉速 RPS",
    "266": "壓縮機除霜停機溫度 °C",
    "267": "壓縮機降頻溫度 °C",
    "268": "降頻 PI 更新間隔（秒）",
    "269": "除霜模式"
  },
  "bits": {
    "302": [
      "庫溫1高溫",
      "庫溫1低溫",
      "庫溫2高溫",
      "庫溫2低溫",
      "門1開啟",
      "門2開啟"
    ],
    "303": [
      "環境溫度高溫",
      "環境溫度低溫",
      "庫溫1高溫",
      "庫溫1低溫",
      "庫溫2高溫",
      "庫溫2低溫",
      "回風高溫",
      "回風低溫",
      "蒸發器盤管高溫",
      "蒸發器盤管低溫",
      "液管高溫",
      "液管低溫",
      "膨脹閥出口高溫",
      "膨脹閥出口低溫",
      "壓縮機吸氣高溫",
      "壓縮機吸氣低溫"
    ],
    "304": [
      "壓縮機排氣高溫",
      "壓縮機排氣低溫",
      "門框高溫",
      "門框低溫",
      "內風機運轉異常",
      "外風機運轉異常",
      "壓縮機運轉異常",
      "壓縮機訊號異常",
      "溫溼度感測器通訊異常"
    ]
  }
};
