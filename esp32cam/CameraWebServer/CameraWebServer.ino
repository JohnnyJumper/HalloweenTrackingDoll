#include "esp_camera.h"
#include <WiFi.h>
#include <WiFiClient.h>

#include "SocketIOclientMod.hpp"
#include <ArduinoJson.h>
#include <ESP32Servo.h>
#include <SocketIOclient.h>
#include <WebSocketsClient.h>
// ===========================
// Select camera model in board_config.h
// ===========================
#include "board_config.h"

bool askedToJoin = false;
bool dollReady = false;

// ===========================
// Enter your WiFi credentials
// ===========================
const char *ssid = "ATTscapapa";
const char *password = "bread6377arrive";
const char *host = "192.168.1.94";
const uint16_t port = 3000;
const char *DEVICE_ID = "esp32cam-01";
const char *TOKEN = "placeholder";

#define PAN_PIN 14

Servo panServo;
SocketIOclientMod socketIO;

void configure_camera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer = LEDC_TIMER_0;
  config.pin_d0 = Y2_GPIO_NUM;
  config.pin_d1 = Y3_GPIO_NUM;
  config.pin_d2 = Y4_GPIO_NUM;
  config.pin_d3 = Y5_GPIO_NUM;
  config.pin_d4 = Y6_GPIO_NUM;
  config.pin_d5 = Y7_GPIO_NUM;
  config.pin_d6 = Y8_GPIO_NUM;
  config.pin_d7 = Y9_GPIO_NUM;
  config.pin_xclk = XCLK_GPIO_NUM;
  config.pin_pclk = PCLK_GPIO_NUM;
  config.pin_vsync = VSYNC_GPIO_NUM;
  config.pin_href = HREF_GPIO_NUM;
  config.pin_sccb_sda = SIOD_GPIO_NUM;
  config.pin_sccb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn = PWDN_GPIO_NUM;
  config.pin_reset = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.frame_size = FRAMESIZE_UXGA;
  config.pixel_format = PIXFORMAT_JPEG; // for streaming
  // config.pixel_format = PIXFORMAT_RGB565; // for face detection/recognition
  config.grab_mode = CAMERA_GRAB_WHEN_EMPTY;
  config.fb_location = CAMERA_FB_IN_PSRAM;
  config.jpeg_quality = 12;
  config.fb_count = 1;

  // if PSRAM IC present, init with UXGA resolution and higher JPEG quality
  //                      for larger pre-allocated frame buffer.
  if (config.pixel_format == PIXFORMAT_JPEG) {
    if (psramFound()) {
      config.jpeg_quality = 10;
      config.fb_count = 2;
      config.grab_mode = CAMERA_GRAB_LATEST;
    } else {
      // Limit the frame size when PSRAM is not available
      config.frame_size = FRAMESIZE_SVGA;
      config.fb_location = CAMERA_FB_IN_DRAM;
    }
  } else {
    // Best option for face detection/recognition
    config.frame_size = FRAMESIZE_240X240;
#if CONFIG_IDF_TARGET_ESP32S3
    config.fb_count = 2;
#endif
  }

  // camera init
  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("Camera init failed with error 0x%x", err);
    return;
  }

  sensor_t *s = esp_camera_sensor_get();
  // initial sensors are flipped vertically and colors are a bit saturated
  if (s->id.PID == OV3660_PID) {
    s->set_vflip(s, 1);       // flip it back
    s->set_brightness(s, 1);  // up the brightness just a bit
    s->set_saturation(s, -2); // lower the saturation
  }
  // drop down frame size for higher initial frame rate
  if (config.pixel_format == PIXFORMAT_JPEG) {
    s->set_framesize(s, FRAMESIZE_QVGA);
  }

#if defined(CAMERA_MODEL_M5STACK_WIDE) || defined(CAMERA_MODEL_M5STACK_ESP32CAM)
  s->set_vflip(s, 1);
  s->set_hmirror(s, 1);
#endif

#if defined(CAMERA_MODEL_ESP32S3_EYE)
  s->set_vflip(s, 1);
#endif
}

void socketIOEvent(socketIOmessageType_t type, uint8_t *payload,
                   size_t length) {
  switch (type) {
  case sIOtype_CONNECT:
    // This fires when Engine.IO is open and also on namespace acks.
    Serial.println("Connecting to /");
    socketIO.send(sIOtype_CONNECT, "/");
    askedToJoin = true;
    break;
  case sIOtype_EVENT: {
    Serial.printf("[IO] Received event %.*s\n", (int)length, (char *)payload);
    if (length >= 14 && strstr((char *)payload, "[\"server_ready\"")) {
      dollReady = true;
      break;
    }
    DynamicJsonDocument *doc = parseEvent(payload, length);
    if (doc == nullptr) {
      Serial.printf("[IO] Failed to parse the even %.*s\n", (int)length,
                    (char *)payload);
      break;
    }
    JsonArray arr = doc->as<JsonArray>();
    if (arr.size() > 0) {
      const char *event = arr[0];
      if (!strcmp(event, "control")) {
        JsonVariant data = arr[1];
        int pan = data["pan"];
        int tilt = data["tilt"];
        Serial.printf("Received parsed control event\n pan: %d\n tilt: %.d\n",
                      pan, tilt);
        panServo.write(pan);
        Serial.println("Finished writing pan to panServo");
      }
    }
    delete doc;
    break;
  }
  case sIOtype_DISCONNECT:
    Serial.printf("[IO] Disconnected %.*s\n", (int)length, (char *)payload);
    askedToJoin = false;
    dollReady = false;
    break;
  case sIOtype_ERROR:
    Serial.printf("[IO] ERROR: %.*s\n", (int)length, (char *)payload);
    break;
  default:
    Serial.printf("[IO] anotherEvent: %.*s\n", (int)length, (char *)payload);
    break;
  }
}

DynamicJsonDocument *parseEvent(uint8_t *payload, size_t length) {
  char *sptr = NULL;
  int id = strtol((char *)payload, &sptr, 10);
  Serial.printf("[IOc] get event: %s id: %d\n", payload, id);
  if (id) {
    payload = (uint8_t *)sptr;
  }
  DynamicJsonDocument *doc = new DynamicJsonDocument(1024);
  DeserializationError error = deserializeJson(*doc, payload, length);
  if (error) {
    Serial.print(F("deserializeJson() failed: "));
    Serial.println(error.c_str());
    delete doc;
    return nullptr;
  }

  return doc;
}

bool emitFrameBinaryOnce() {
  if (!dollReady)
    return false;
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) {
    static uint32_t misses = 0;
    misses++;
    Serial.printf("esp_camera_fb_get() returned NULL (%u)\n", misses);

    if (misses >= 5) {
      Serial.println("Reinitializing camera...");
      esp_camera_deinit();
      configure_camera();
      misses = 0;
    }
    return false;
  }
  Serial.println("Emitting frame...");
  socketIO.sendBIN(fb->buf, fb->len);
  esp_camera_fb_return(fb);
  Serial.println("Done emitting.");

  return true;
}

void connectToWifi() {
  Serial.print("WiFi connecting");
  WiFi.begin(ssid, password);
  WiFi.setSleep(false);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\nWiFi connected");
}

void setup() {
  Serial.begin(115200);
  Serial.setDebugOutput(true);
  Serial.println();

  for (uint8_t t = 4; t > 0; t--) {
    Serial.printf("[SETUP] BOOT WAIT %d...\n", t);
    Serial.flush();
    delay(1000);
  }

  ESP32PWM::allocateTimer(1);
  ESP32PWM::allocateTimer(2);
  ESP32PWM::allocateTimer(3);

  panServo.setPeriodHertz(50);
  panServo.attach(PAN_PIN);
  Serial.println("Servos initialized");

  configure_camera();
  connectToWifi();

  Serial.println("Registering socket configs");
  socketIO.onEvent(socketIOEvent);

  // Engine.IO v4 websocket transport + handshake query (deviceId, token)
  String url = String("/socket.io/?deviceId=") + DEVICE_ID + "&token=" + TOKEN +
               "&EIO=4";
  Serial.println("Socket connecting...");
  socketIO.begin(host, port, url);
}

unsigned long lastSend = 0;
const unsigned long minIntervalMs = 500;

void loop() {
  socketIO.loop();
  unsigned long now = millis();
  if (dollReady && socketIO.isConnected() &&
      (now - lastSend) >= minIntervalMs) {
    if (emitFrameBinaryOnce()) {
      lastSend = now;
    }
  }
}
