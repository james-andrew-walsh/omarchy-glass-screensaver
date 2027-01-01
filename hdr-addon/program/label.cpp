// Loaded into the one Quickshell that shows the glass in HDR, with LD_PRELOAD. It does two things there:
// - It labels every window as HDR10. Qt sends that label only if the window's format asks for it, and Quickshell
//   has no way to ask. The label also says that the picture is no brighter than ordinary white, which isn't so:
//   else Hyprland would darken all of it to make room for light up to 10000 nits.
// - It follows the requests to the desktop, and ends the program rather than let it show a picture without
//   the label. Hyprland would take such a picture for an ordinary one and cut off all its light.
#include <QColorSpace>
#include <QSurfaceFormat>

#include <wayland-client-core.h>

#include <cstdarg>
#include <cstdlib>
#include <cstring>
#include <dlfcn.h>
#include <map>
#include <mutex>
#include <unistd.h>

__attribute__((constructor)) static void label() {
  unsetenv("LD_PRELOAD"); // for this program only, not for any that it starts
  QSurfaceFormat format = QSurfaceFormat::defaultFormat();
  format.setColorSpace(QColorSpace(QColorSpace::Bt2100Pq));
  QSurfaceFormat::setDefaultFormat(format);
}

namespace {

// From the color management protocol.
constexpr uint32_t Pq = 11;
constexpr uint32_t Bt2020 = 6;
// In nits, the darkest in steps of 0.0001.
constexpr uint32_t Darkest = 50, Brightest = 203, White = 203;

struct Creator { uint32_t transfer = 0, primaries = 0; bool luminances = false; };
struct Surface { bool screensaver = false, picture = false, labeled = false, judged = false; };

// By the numbers the objects have on the wire. Those are used again once an object is gone.
std::mutex mutex;
std::map<uint32_t, Creator> creators;
std::map<uint32_t, bool> descriptions; // whether it is the label above
std::map<uint32_t, uint32_t> labelers; // the surface each one labels
std::map<uint32_t, Surface> surfaces;

uint32_t idOf(const wl_argument& argument) {
  return argument.o ? wl_proxy_get_id(reinterpret_cast<wl_proxy*>(argument.o)) : 0;
}

void say(const char* line) {
  if (write(STDOUT_FILENO, line, strlen(line)) < 0) {}
}

bool is(const char* a, const char* b) { return strcmp(a, b) == 0; }

// Before the request goes out.
void follow(const char* type, const char* request, uint32_t id, wl_argument* args) {
  if (is(type, "wl_surface")) {
    if (is(request, "destroy")) surfaces.erase(id);
    else if (is(request, "attach")) surfaces[id].picture = args[0].o != nullptr;
    else if (is(request, "commit")) {
      Surface& surface = surfaces[id];
      if (!surface.screensaver || !surface.picture || surface.judged) return;
      if (!surface.labeled) {
        say("GLASS_UNLABELED\n");
        _exit(3);
      }
      surface.judged = true;
      say("GLASS_LABELED\n");
    }
  } else if (is(type, "wp_image_description_creator_params_v1")) {
    if (is(request, "set_tf_named")) creators[id].transfer = args[0].u;
    else if (is(request, "set_primaries_named")) creators[id].primaries = args[0].u;
    else if (is(request, "set_luminances")) {
      creators[id].luminances = true;
      args[0].u = Darkest, args[1].u = Brightest, args[2].u = White;
    }
  } else if (is(type, "wp_color_management_surface_v1")) {
    if (is(request, "set_image_description")) surfaces[labelers[id]].labeled = descriptions[idOf(args[0])];
    else if (is(request, "unset_image_description") || is(request, "destroy")) {
      surfaces[labelers[id]].labeled = false;
    }
  } else if (is(type, "zwlr_layer_shell_v1") && is(request, "get_layer_surface")) {
    // new layer surface, surface, output, layer, namespace
    surfaces[idOf(args[1])].screensaver = args[4].s && is(args[4].s, "org.omarchy.screensaver");
  }
}

// After a request that made something.
void made(const char* type, const char* request, uint32_t id, const wl_argument* args, uint32_t result) {
  if (is(type, "wp_color_manager_v1")) {
    if (is(request, "create_parametric_creator")) creators[result] = Creator();
    else if (is(request, "get_surface")) labelers[result] = idOf(args[1]);
    else descriptions[result] = false; // other ways to make a description
  } else if (is(type, "wp_image_description_creator_params_v1") && is(request, "create")) {
    const Creator& creator = creators[id];
    descriptions[result] = creator.transfer == Pq && creator.primaries == Bt2020;
  }
}

} // namespace

// Stands in front of libwayland's own, which does the same but for the following: it reads the arguments as
// the request's signature says and passes them on.
extern "C" __attribute__((visibility("default"))) wl_proxy* wl_proxy_marshal_flags(
    wl_proxy* proxy, uint32_t opcode, const wl_interface* interface, uint32_t version, uint32_t flags, ...) {
  static const auto send = reinterpret_cast<decltype(&wl_proxy_marshal_array_flags)>(
      dlsym(RTLD_NEXT, "wl_proxy_marshal_array_flags"));

  const wl_interface* type = wl_proxy_get_interface(proxy);
  const wl_message& message = type->methods[opcode];
  const uint32_t id = wl_proxy_get_id(proxy); // it may be gone after the request

  wl_argument args[20] = {}; // as many as libwayland takes
  int count = 0;
  va_list list;
  va_start(list, flags);
  for (const char* c = message.signature; *c && count < 20; c++) {
    switch (*c) {
    case 'i': args[count++].i = va_arg(list, int32_t); break;
    case 'u': args[count++].u = va_arg(list, uint32_t); break;
    case 'f': args[count++].f = va_arg(list, wl_fixed_t); break;
    case 's': args[count++].s = va_arg(list, const char*); break;
    case 'o':
    case 'n': args[count++].o = va_arg(list, wl_object*); break;
    case 'a': args[count++].a = va_arg(list, wl_array*); break;
    case 'h': args[count++].h = va_arg(list, int32_t); break;
    default: break; // a version number, or ? for one that may be null
    }
  }
  va_end(list);

  bool dim = false;
  {
    std::lock_guard lock(mutex);
    follow(type->name, message.name, id, args);
    dim = is(type->name, "wp_image_description_creator_params_v1") && is(message.name, "create") && !creators[id].luminances;
  }
  if (dim) {
    for (int i = 0; i < type->method_count; i++) {
      if (!is(type->methods[i].name, "set_luminances")) continue;
      wl_argument luminances[3] = {};
      luminances[0].u = Darkest, luminances[1].u = Brightest, luminances[2].u = White;
      send(proxy, i, nullptr, version, 0, luminances);
    }
  }
  wl_proxy* result = send(proxy, opcode, interface, version, flags, args);
  if (result) {
    std::lock_guard lock(mutex);
    made(type->name, message.name, id, args, wl_proxy_get_id(result));
  }
  return result;
}
