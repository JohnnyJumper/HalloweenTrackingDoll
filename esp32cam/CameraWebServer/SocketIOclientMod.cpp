// https://github.com/Inglebard/esp32cam-relay/blob/main/socketIO/esp32camsocketio
#include "SocketIOclientMod.hpp"

// send text frame followed by binary frame
bool SocketIOclientMod::sendBIN(uint8_t *payload, size_t length,
                                bool headerToPayload) {

  // text frame content including hostname and placeholder:
  // 451["pic",{"hostname":"ESP32_cam","image":{"placeholder":true,"num":0}}]
  char binaryLeadFrame[64];
  strcpy(binaryLeadFrame, "451-[\"frame\",{\"_placeholder\":true,\"num\":0}]");

  bool ret = false;
  if (length == 0) {
    length = strlen((const char *)payload);
  }
  ret = sendFrame(&_client, WSop_text, (uint8_t *)binaryLeadFrame,
                  strlen((const char *)binaryLeadFrame), true, headerToPayload);

  if (ret) {
    ret = sendFrame(&_client, WSop_binary, payload, length, true,
                    headerToPayload);
  }
  return ret;
}
