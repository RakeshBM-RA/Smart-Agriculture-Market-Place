/*
 * ================================================================
 * AgriSmart — ESP32 Multi-Sensor Telemetry Firmware
 * ================================================================
 * Sensors:
 * 1. DHT22: Temperature + Humidity
 * 2. DS18B20: Temperature in the Soil
 * 3. FC-37: Rain Detection
 * 4. Soil Moisture Sensor
 * 5. Analog pH Sensor
 *
 * Communication: Wi-Fi HTTP POST + USB Serial
 * Endpoint: /api/iot/telemetry
 *
 * IMPORTANT:
 * DHT22 and DS18B20 must use separate GPIO pins.
 * Verify the actual wiring before uploading.
 * ================================================================
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <math.h>

// ================================================================
// 1. WI-FI CONFIGURATION
// ================================================================

const char* WIFI_SSID = "123";
const char* WIFI_PASSWORD = "12345678";

// Update this to your computer's current local IP address.
const char* SERVER_URL =
  "http://10.221.163.243:3000/api/iot/telemetry";

// ================================================================
// 2. TIMING CONFIGURATION
// ================================================================

const unsigned long TRANSMIT_INTERVAL_MS = 3000;
const unsigned long WIFI_RECONNECT_INTERVAL_MS = 10000;
const unsigned long HTTP_TIMEOUT_MS = 4000;

// ================================================================
// 3. SENSOR GPIO CONFIGURATION
// ================================================================

// DHT22: Ambient temperature and humidity
#define DHTPIN 4
#define DHTTYPE DHT22

// DS18B20: Temperature in the soil
// IMPORTANT: Move its DATA wire to GPIO 15 before using this pin.
// Keep the appropriate 4.7k pull-up resistor on its data line.
#define ONE_WIRE_BUS 4

// FC-37 rain detector
#define RAIN_DIGITAL_PIN 13
#define RAIN_ANALOG_PIN 34

// Soil moisture sensor
#define SOIL_ANALOG_PIN 35

// Analog pH sensor
// GPIO 32 must be free and connected to the module's analog output.
#define PH_ANALOG_PIN 32

// ================================================================
// 4. CALIBRATION SETTINGS
// ================================================================

// These soil moisture values are provisional.
// Calibrate them using your actual sensor and soil.
const int SOIL_AIR_VALUE = 3300;
const int SOIL_WATER_VALUE = 1350;

// These pH values are provisional.
// Calibrate with known pH buffer solutions before trusting pH results.
const float PH_NEUTRAL_VOLTAGE = 1.65;
const float PH_SLOPE = 0.12;

// ================================================================
// 5. DEVICE INFORMATION
// ================================================================

const char* DEVICE_ID = "esp32-agri-01";
const char* DEVICE_NAME = "ESP32 Precision Station";
const char* FIRMWARE_VERSION = "v2.3.0";

// ================================================================
// 6. SENSOR OBJECTS
// ================================================================

DHT dht(DHTPIN, DHTTYPE);

OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature probeSensors(&oneWire);

// ================================================================
// 7. RUNTIME VARIABLES
// ================================================================

unsigned long lastTransmitTime = 0;
unsigned long lastWifiRetryTime = 0;

unsigned long totalPacketsSent = 0;
unsigned long totalPacketsSuccess = 0;
unsigned long totalPacketsFailed = 0;

// ================================================================
// 8. SETUP
// ================================================================

void setup() {
  Serial.begin(115200);
  delay(500);

  analogReadResolution(12);

  pinMode(RAIN_DIGITAL_PIN, INPUT);
  pinMode(RAIN_ANALOG_PIN, INPUT);
  pinMode(SOIL_ANALOG_PIN, INPUT);
  pinMode(PH_ANALOG_PIN, INPUT);

  dht.begin();
  probeSensors.begin();

  Serial.println();
  Serial.println(F("========================================"));
  Serial.println(F(" AgriSmart ESP32 Sensor Station"));
  Serial.println(F("========================================"));

  Serial.printf("Device ID: %s\n", DEVICE_ID);
  Serial.printf("Firmware: %s\n", FIRMWARE_VERSION);
  Serial.printf("Server: %s\n", SERVER_URL);

  Serial.println(F("Sensor pins:"));
  Serial.println(F("DHT22: GPIO 4"));
  Serial.println(F("DS18B20: GPIO 15"));
  Serial.println(F("Rain AO: GPIO 34"));
  Serial.println(F("Rain DO: GPIO 13"));
  Serial.println(F("Soil moisture AO: GPIO 35"));
  Serial.println(F("pH AO: GPIO 32"));

  Serial.println();
  Serial.println(F("IMPORTANT: Verify that your physical wiring"));
  Serial.println(F("matches the GPIO assignments above."));
  Serial.println();

  initWiFi();
}

// ================================================================
// 9. WI-FI INITIALIZATION
// ================================================================

void initWiFi() {
  if (strlen(WIFI_SSID) == 0 ||
      String(WIFI_SSID) == "YOUR_WIFI_SSID") {
    Serial.println(F("[WIFI] Configure Wi-Fi credentials first."));
    return;
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  Serial.print(F("[WIFI] Connecting"));

  int attempts = 0;

  while (WiFi.status() != WL_CONNECTED &&
         attempts < 20) {
    delay(500);
    Serial.print(".");
    attempts++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println();
    Serial.println(F("[WIFI] Connected"));
    Serial.print(F("ESP32 IP: "));
    Serial.println(WiFi.localIP());
    Serial.printf("Signal: %d dBm\n", WiFi.RSSI());
  } else {
    Serial.println();
    Serial.println(F("[WIFI] Connection failed."));
    Serial.println(F("[WIFI] Will retry automatically."));
  }
}

// ================================================================
// 10. WI-FI RECONNECTION
// ================================================================

void handleWiFiReconnection() {
  if (String(WIFI_SSID) == "YOUR_WIFI_SSID" ||
      strlen(WIFI_SSID) == 0) {
    return;
  }

  if (WiFi.status() != WL_CONNECTED) {
    unsigned long now = millis();

    if (now - lastWifiRetryTime >=
        WIFI_RECONNECT_INTERVAL_MS) {
      lastWifiRetryTime = now;

      Serial.println(F("[WIFI] Reconnecting..."));

      WiFi.disconnect();
      WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    }
  }
}

// ================================================================
// 11. FILTERED ADC READING
// ================================================================

// Average multiple ADC samples to reduce noise.
// This does not replace calibration or detect a disconnected sensor.
float readFilteredAdc(int pin) {
  if (pin < 0) {
    return NAN;
  }

  long sum = 0;

  for (int i = 0; i < 15; i++) {
    sum += analogRead(pin);
    delay(3);
  }

  return (float)sum / 15.0f;
}

// ================================================================
// 12. MAIN LOOP
// ================================================================

void loop() {
  handleWiFiReconnection();

  unsigned long now = millis();

  if (now - lastTransmitTime >=
      TRANSMIT_INTERVAL_MS) {
    lastTransmitTime = now;
    processAndSendSensors();
  }
}

// ================================================================
// 13. READ SENSORS AND SEND TELEMETRY
// ================================================================

void processAndSendSensors() {

  // --------------------------------------------------------------
  // A. DHT22 — TEMPERATURE AND HUMIDITY
  // --------------------------------------------------------------

  float dhtHumidity = dht.readHumidity();
  float dhtTempC = dht.readTemperature();

  bool dhtValid =
    !isnan(dhtHumidity) &&
    !isnan(dhtTempC) &&
    dhtTempC >= -40.0 &&
    dhtTempC <= 80.0 &&
    dhtHumidity >= 0.0 &&
    dhtHumidity <= 100.0;

  // --------------------------------------------------------------
  // B. DS18B20 — TEMPERATURE IN THE SOIL
  // --------------------------------------------------------------

  probeSensors.requestTemperatures();

  float probeTempC =
    probeSensors.getTempCByIndex(0);

  bool probeValid =
    probeTempC != DEVICE_DISCONNECTED_C &&
    isfinite(probeTempC) &&
    probeTempC >= -55.0 &&
    probeTempC <= 125.0;

  // --------------------------------------------------------------
  // C. FC-37 — RAIN DETECTION
  // --------------------------------------------------------------

  float rainRaw =
    readFilteredAdc(RAIN_ANALOG_PIN);

  int rainRawAdc = -1;

  bool rainReadingValid =
    isfinite(rainRaw) &&
    rainRaw >= 0.0f &&
    rainRaw <= 4095.0f;

  if (rainReadingValid) {
    rainRawAdc = (int)(rainRaw + 0.5f);
  }

  /*
   * USER-REQUESTED RAIN RULE:
   *
   * ADC < 4095  => RAIN DETECTED
   * ADC == 4095 => NO RAIN DETECTED
   *
   * This assumes the analog output is 4095 when dry.
   * Verify dry and wet readings on your actual sensor.
   */

  bool isRainDetected =
    rainReadingValid && rainRawAdc < 4095;

  Serial.print(F("[RAIN] ADC: "));

  if (!rainReadingValid) {
    Serial.println(F("INVALID READING"));
  } else {
    Serial.printf("%d -> %s\n",
      rainRawAdc,
      isRainDetected
        ? "RAIN DETECTED"
        : "NO RAIN DETECTED");
  }

  // --------------------------------------------------------------
  // D. SOIL MOISTURE
  // --------------------------------------------------------------

  float soilRaw =
    readFilteredAdc(SOIL_ANALOG_PIN);

  bool soilReadingValid =
    isfinite(soilRaw) &&
    soilRaw >= 0.0f &&
    soilRaw <= 4095.0f;

  float moisturePct = NAN;

  if (soilReadingValid) {
    moisturePct =
      ((SOIL_AIR_VALUE - soilRaw) /
       (float)(SOIL_AIR_VALUE - SOIL_WATER_VALUE))
      * 100.0f;

    moisturePct = constrain(
      moisturePct, 0.0f, 100.0f);
  }

  const char* soilCondition = "invalid";

  if (soilReadingValid) {
    if (moisturePct < 30.0f) {
      soilCondition = "Dry";
    } else if (moisturePct < 45.0f) {
      soilCondition = "Low";
    } else if (moisturePct <= 70.0f) {
      soilCondition = "Optimal";
    } else if (moisturePct <= 85.0f) {
      soilCondition = "High";
    } else {
      soilCondition = "Excessive";
    }
  }

  // --------------------------------------------------------------
  // E. ANALOG pH SENSOR
  // --------------------------------------------------------------

  float phRaw =
    readFilteredAdc(PH_ANALOG_PIN);

  bool phReadingValid =
    isfinite(phRaw) &&
    phRaw >= 0.0f &&
    phRaw <= 4095.0f;

  float phValue = NAN;
  const char* phStatus = "invalid";

  if (phReadingValid) {
    float phVoltage =
      (phRaw / 4095.0f) * 3.3f;

    /*
     * PROVISIONAL CALCULATION ONLY.
     * Calibrate the sensor using known buffer solutions.
     * ADC validity alone does not prove that the probe is connected.
     */

    phValue =
      7.0f +
      ((PH_NEUTRAL_VOLTAGE - phVoltage) / PH_SLOPE);

    phValue = constrain(phValue, 0.0f, 14.0f);

    if (phValue < 6.5f) {
      phStatus = "acidic";
    } else if (phValue > 7.5f) {
      phStatus = "alkaline";
    } else {
      phStatus = "neutral";
    }
  }

  // --------------------------------------------------------------
  // F. WI-FI STATUS
  // --------------------------------------------------------------

  bool isWifiActive =
    WiFi.status() == WL_CONNECTED;

  const char* connectionMode =
    isWifiActive ? "WIFI_HTTP" : "USB_SERIAL";

  // --------------------------------------------------------------
  // 14. BUILD JSON TELEMETRY
  // --------------------------------------------------------------

  String json = "{";

  json += "\"device_id\":\"";
  json += DEVICE_ID;
  json += "\",";

  json += "\"device_name\":\"";
  json += DEVICE_NAME;
  json += "\",";

  json += "\"firmware_version\":\"";
  json += FIRMWARE_VERSION;
  json += "\",";

  json += "\"is_live_hardware\":1,";

  json += "\"connection_mode\":\"";
  json += connectionMode;
  json += "\",";

  json += "\"uptime_ms\":";
  json += String(millis());
  json += ",";

  // No battery sensor installed: do not fabricate a battery value.
  json += "\"signal_rssi\":";

  if (isWifiActive) {
    json += String(WiFi.RSSI());
  } else {
    json += "null";
  }

  json += ",";

  // --------------------------------------------------------------
  // FLAT SENSOR FIELDS — PRESERVE API COMPATIBILITY
  // --------------------------------------------------------------

  json += "\"dht22_temp_c\":";
  json += dhtValid ? String(dhtTempC, 2) : "null";

  json += ",\"dht22_humidity_pct\":";
  json += dhtValid ? String(dhtHumidity, 1) : "null";

  json += ",\"probe_temp_c\":";
  json += probeValid ? String(probeTempC, 2) : "null";

  json += ",\"rain_detected\":";

  if (rainReadingValid) {
    json += isRainDetected ? "1" : "0";
  } else {
    json += "null";
  }

  json += ",\"rain_raw_adc\":";

  if (rainReadingValid) {
    json += String(rainRawAdc);
  } else {
    json += "null";
  }

  json += ",\"ph_value\":";
  json += (phReadingValid && isfinite(phValue))
            ? String(phValue, 2)
            : "null";

  json += ",\"ph_raw_adc\":";

  if (phReadingValid) {
    json += String((int)(phRaw + 0.5f));
  } else {
    json += "null";
  }

  json += ",\"ph_status\":\"";
  json += phStatus;
  json += "\"";

  json += ",\"soil_moisture_pct\":";

  json += soilReadingValid
            ? String(moisturePct, 1)
            : "null";

  json += ",\"soil_moisture_raw_adc\":";

  json += soilReadingValid
            ? String((int)(soilRaw + 0.5f))
            : "null";

  json += ",\"soil_condition\":\"";
  json += soilCondition;
  json += "\",";

  // --------------------------------------------------------------
  // NESTED SENSOR METADATA
  // --------------------------------------------------------------

  json += "\"sensors\":{";

  json += "\"dht22\":{";
  json += "\"sensor_id\":\"dht22-canopy\",";
  json += "\"temp_c\":";
  json += dhtValid ? String(dhtTempC, 2) : "null";
  json += ",\"humidity_pct\":";
  json += dhtValid ? String(dhtHumidity, 1) : "null";
  json += "},";

  json += "\"temp_probe\":{";
  json += "\"sensor_id\":\"ds18b20-probe\",";
  json += "\"temp_c\":";
  json += probeValid ? String(probeTempC, 2) : "null";
  json += "},";

  json += "\"rain\":{";
  json += "\"sensor_id\":\"fc37-rain\",";
  json += "\"detected\":";

  if (rainReadingValid) {
    json += isRainDetected ? "true" : "false";
  } else {
    json += "null";
  }

  json += ",\"raw_adc\":";

  if (rainReadingValid) {
    json += String(rainRawAdc);
  } else {
    json += "null";
  }

  json += "},";

  json += "\"ph\":{";
  json += "\"sensor_id\":\"ph-probe\",";
  json += "\"ph_value\":";

  json += (phReadingValid && isfinite(phValue))
            ? String(phValue, 2)
            : "null";

  json += ",\"raw_adc\":";

  if (phReadingValid) {
    json += String((int)(phRaw + 0.5f));
  } else {
    json += "null";
  }

  json += ",\"status\":\"";
  json += phStatus;
  json += "\"},";

  json += "\"soil_moisture\":{";
  json += "\"sensor_id\":\"soil-vwc\",";
  json += "\"moisture_pct\":";

  json += soilReadingValid
            ? String(moisturePct, 1)
            : "null";

  json += ",\"raw_adc\":";

  json += soilReadingValid
            ? String((int)(soilRaw + 0.5f))
            : "null";

  json += ",\"condition\":\"";
  json += soilCondition;
  json += "\"";

  json += "}";

  json += "}}";

  // --------------------------------------------------------------
  // 15. USB SERIAL OUTPUT
  // --------------------------------------------------------------

  Serial.println(json);

  // --------------------------------------------------------------
  // 16. HTTP POST TO EXISTING BACKEND
  // --------------------------------------------------------------

  if (!isWifiActive) {
    Serial.println(
      F("[STATUS] Wi-Fi offline. No HTTP POST sent."));
    return;
  }

  totalPacketsSent++;

  unsigned long requestStart = millis();

  HTTPClient http;

  http.begin(SERVER_URL);
  http.setTimeout(HTTP_TIMEOUT_MS);

  http.addHeader(
    "Content-Type", "application/json");

  http.addHeader(
    "User-Agent", "ESP32-Agri-Client/2.3");

  int httpResponseCode = http.POST(json);

  unsigned long duration =
    millis() - requestStart;

  if (httpResponseCode >= 200 &&
      httpResponseCode < 300) {

    totalPacketsSuccess++;

    String responseBody = http.getString();

    Serial.printf(
      "[HTTP OK] Code: %d | Time: %lu ms | Sent: %lu | Success: %lu\n",
      httpResponseCode,
      duration,
      totalPacketsSent,
      totalPacketsSuccess
    );

    if (responseBody.length() > 0 &&
        responseBody.length() < 300) {
      Serial.printf(
        "[HTTP RESPONSE] %s\n",
        responseBody.c_str()
      );
    }

  } else if (httpResponseCode > 0) {

    totalPacketsFailed++;

    String responseBody = http.getString();

    Serial.printf(
      "[HTTP ERROR] Server returned: %d\n",
      httpResponseCode
    );

    if (responseBody.length() > 0) {
      Serial.println(responseBody);
    }

  } else {

    totalPacketsFailed++;

    Serial.printf(
      "[HTTP ERROR] %s\n",
      http.errorToString(httpResponseCode).c_str()
    );
  }

  http.end();
}