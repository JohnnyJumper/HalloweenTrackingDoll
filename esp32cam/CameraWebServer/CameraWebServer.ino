#include "esp_camera.h"
#include <WiFi.h>
#include <WiFiClient.h>

#include "SocketIOclientMod.hpp"
#include <ArduinoJson.h>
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

#if defined(CAMERA_MODEL_ESP_EYE)
  pinMode(13, INPUT_PULLUP);
  pinMode(14, INPUT_PULLUP);
#endif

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
  case sIOtype_EVENT:
    Serial.printf("[IO] Received event %.*s\n", (int)length, (char *)payload);
    if (length >= 14 && strstr((char *)payload, "[\"server_ready\"")) {
      dollReady = true;
    }
    break;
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

bool emitFrameBinaryOnce() {
  if (!dollReady)
    return false;
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb)
    return false;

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
const unsigned long minIntervalMs = 300;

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
