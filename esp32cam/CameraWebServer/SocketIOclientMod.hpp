// https://github.com/Inglebard/esp32cam-relay/blob/main/socketIO/esp32camsocketio/
#include <SocketIOclient.h>
#include <WebSocketsClient.h>

class SocketIOclientMod : public SocketIOclient {
public:
  bool sendBIN(uint8_t *payload, size_t length, bool headerToPayload = false);
};
