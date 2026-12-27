#include "net/account_routes.hpp"

#include "app/session.hpp"
#include "core/json.hpp"
#include "world/world_catalog.hpp"

namespace florr::net {

bool is_account_route(std::string_view target) {
  const auto path = route_path(target);
  return path == "/world/accounts/register" || path == "/world/accounts/token" ||
         path == "/world/accounts/reset-password" || path == "/world/accounts/verify" ||
         path == "/world/accounts/policy";
}

AccountResponse handle_account_request(std::string_view method, std::string_view target,
                                       std::string_view content_type, std::string_view body,
                                       store::Guests& guests,
                                       const world::WorldCatalog* catalog) {
  if (!is_account_route(target)) {
    return error(404, "unknown-route");
  }
  if (route_path(target) == "/world/accounts/policy") {
    if (method != "GET") {
      return error(405, "method-not-allowed");
    }
    const auto settings = guests.world_settings();
    return {200, std::string("{\"allowGuests\":") +
                     (settings.allow_guests ? "true" : "false") +
                     ",\"levelCap\":" + std::to_string(guests.progression().level_cap) +
                     ",\"tpMultiplier\":" + std::to_string(guests.progression().tp_multiplier) +
                     ",\"cancelMarkConfinement\":" +
                     (settings.cancel_mark_confinement ? "true" : "false") +
                     (catalog ? ",\"catalog\":" + catalog->json() : "") + "}"};
  }
  if (method != "POST") {
    return error(405, "method-not-allowed");
  }
  if (auto failure = validate_json_body(body, content_type, 4096)) {
    return *failure;
  }
  core::JsonValue input;
  try {
    input = core::parse_json(body);
  } catch (const core::JsonError&) {
    return error(400, "invalid-request");
  }
  if (!input.is_object()) {
    return error(400, "invalid-request");
  }
  if (route_path(target) == "/world/accounts/verify") {
    const auto* token = input.find("token");
    if (!token || !token->is_string()) {
      return error(400, "invalid-request");
    }
    return !guests.account_for_token(token->as_string()).empty() ? AccountResponse{204, {}}
                                                                 : error(401, "invalid-token");
  }
  const auto* name = input.find("username");
  const auto* password = input.find("password");
  if (!password || !password->is_string() || (name && !name->is_string())) {
    return error(400, "invalid-request");
  }
  const bool registration = route_path(target) == "/world/accounts/register";
  store::AccountResult account;
  if (route_path(target) == "/world/accounts/reset-password") {
    const auto* token = input.find("token");
    if (!token || !token->is_string()) {
      return error(400, "invalid-request");
    }
    account = guests.reset_password(token->as_string(), password->as_string(),
                                    name ? name->as_string() : "");
  } else {
    if (!name) {
      return error(400, "invalid-request");
    }
    account = registration ? guests.register_account(name->as_string(), password->as_string())
                           : guests.account_token(name->as_string(), password->as_string());
  }
  if (!account.success) {
    const bool unauthorized =
        account.error == "invalid-credentials" || account.error == "invalid-token";
    return error(account.error == "name-taken" ? 409 : unauthorized ? 401 : 400, account.error);
  }
  // Both stored fields use the game's ASCII name alphabet or hexadecimal tokens.
  return {registration ? 201U : 200U, "{\"username\":\"" + account.name + "\",\"token\":\"" +
                                          account.token + "\",\"url\":\"/?token=" + account.token +
                                          "\"}"};
}

AccountResponse handle_chat_preferences_request(std::string_view method,
                                                std::string_view authorization,
                                                std::string_view content_type,
                                                std::string_view body, store::Guests& guests,
                                                app::Sessions& sessions) {
  if (method != "GET" && method != "POST") {
    return error(405, "method-not-allowed");
  }
  const auto account = authenticated_account(authorization, guests);
  if (account.empty()) {
    return error(401, "invalid-token");
  }
  if (method == "GET") {
    const auto settings = guests.social_settings(account);
    return {200, std::string("{\"superCraft\":") +
                     (settings.super_craft_chat ? "true}" : "false}")};
  }
  if (auto failure = validate_json_body(body, content_type, 256)) {
    return *failure;
  }
  core::JsonValue input;
  try {
    input = core::parse_json(body);
  } catch (const core::JsonError&) {
    return error(400, "invalid-request");
  }
  if (!input.is_object() || input.size() != 1) {
    return error(400, "invalid-request");
  }
  const auto* enabled = input.find("superCraft");
  if (!enabled || !enabled->is_boolean()) {
    return error(400, "invalid-request");
  }
  if (!sessions.set_super_craft_chat(account, enabled->as_bool())) {
    return error(401, "invalid-token");
  }
  return {200, std::string("{\"superCraft\":") + (enabled->as_bool() ? "true}" : "false}")};
}

namespace {
std::string preferences_json(const store::PlayerUiPreferences& prefs) {
  return std::string("{\"autoSwitchTalents\":") + (prefs.auto_switch_talents ? "true" : "false") +
         ",\"hideLowRarityDrops\":" + (prefs.hide_low_rarity_drops ? "true" : "false") + "}";
}

std::string talent_presets_json(const app::Sessions::TalentPresetsState& state) {
  std::string out = "{\"activeSlot\":" + std::to_string(state.active_slot) + ",\"slots\":[";
  for (std::uint32_t slot = 0; slot < 5; ++slot) {
    if (slot > 0) out += ',';
    const store::TalentPreset* found = nullptr;
    for (const auto& preset : state.presets) {
      if (preset.slot == slot) {
        found = &preset;
        break;
      }
    }
    out += "{\"slot\":" + std::to_string(slot) + ",\"saved\":" + (found ? "true" : "false") +
           ",\"count\":" + std::to_string(found ? found->talents.size() : std::size_t{}) +
           ",\"talents\":[";
    if (found) {
      bool first = true;
      for (const auto id : found->talents) {
        if (!first) out += ',';
        first = false;
        out += std::to_string(id);
      }
    }
    out += "]}";
  }
  out += "]}";
  return out;
}
}  // namespace

AccountResponse handle_preferences_request(std::string_view method, std::string_view authorization,
                                           std::string_view content_type, std::string_view body,
                                           store::Guests& guests, app::Sessions& sessions) {
  if (method != "GET" && method != "POST") {
    return error(405, "method-not-allowed");
  }
  const auto account = authenticated_account(authorization, guests);
  if (account.empty()) {
    return error(401, "invalid-token");
  }
  if (method == "GET") {
    return {200, preferences_json(sessions.ui_preferences(account))};
  }
  if (auto failure = validate_json_body(body, content_type, 512)) {
    return *failure;
  }
  core::JsonValue input;
  try {
    input = core::parse_json(body);
  } catch (const core::JsonError&) {
    return error(400, "invalid-request");
  }
  if (!input.is_object() || input.size() == 0 || input.size() > 2) {
    return error(400, "invalid-request");
  }
  std::optional<bool> auto_switch;
  std::optional<bool> hide_drops;
  for (const auto& [key, val] : input.members()) {
    if (!val.is_boolean()) return error(400, "invalid-request");
    if (key == "autoSwitchTalents") auto_switch = val.as_bool();
    else if (key == "hideLowRarityDrops") hide_drops = val.as_bool();
    else return error(400, "invalid-request");
  }
  if (!auto_switch && !hide_drops) {
    return error(400, "invalid-request");
  }
  if (!sessions.set_ui_preferences(account, auto_switch, hide_drops)) {
    return error(401, "invalid-token");
  }
  return {200, preferences_json(sessions.ui_preferences(account))};
}

AccountResponse handle_talent_presets_request(std::string_view method,
                                              std::string_view authorization,
                                              std::string_view content_type, std::string_view body,
                                              store::Guests& guests, app::Sessions& sessions) {
  if (method != "GET" && method != "POST") {
    return error(405, "method-not-allowed");
  }
  const auto account = authenticated_account(authorization, guests);
  if (account.empty()) {
    return error(401, "invalid-token");
  }
  if (method == "GET") {
    return {200, talent_presets_json(sessions.talent_presets_state(account))};
  }
  if (auto failure = validate_json_body(body, content_type, 512)) {
    return *failure;
  }
  core::JsonValue input;
  try {
    input = core::parse_json(body);
  } catch (const core::JsonError&) {
    return error(400, "invalid-request");
  }
  if (!input.is_object() || input.size() != 2) {
    return error(400, "invalid-request");
  }
  const auto* action = input.find("action");
  const auto* slot = input.find("slot");
  if (!action || !action->is_string() || !slot || !slot->is_number()) {
    return error(400, "invalid-request");
  }
  const auto& act = action->as_string();
  if (act != "load" && act != "save" && act != "delete") {
    return error(400, "invalid-request");
  }
  std::int64_t slot_num{};
  try {
    slot_num = slot->as_integer();
  } catch (const core::JsonError&) {
    return error(400, "invalid-request");
  }
  if (slot_num < 0 || slot_num > 4) {
    return error(400, "invalid-request");
  }
  const auto state =
      sessions.mutate_talent_preset(account, act, static_cast<std::uint32_t>(slot_num));
  if (!state.ok) {
    const unsigned status = state.error == "unknown-account" ? 401
                            : state.error == "preset-not-found" ? 404
                                                                : 409;
    return error(status, state.error.empty() ? "talent-preset-failed" : state.error);
  }
  return {200, talent_presets_json(state)};
}

AccountResponse handle_role_request(std::string_view method, std::string_view authorization,
                                    std::string_view content_type, std::string_view body,
                                    store::Guests& guests) {
  if (method != "GET" && method != "POST") {
    return error(405, "method-not-allowed");
  }
  const auto account = authenticated_account(authorization, guests);
  if (account.empty()) {
    return error(401, "invalid-token");
  }
  if (method == "GET") {
    return {200, std::string("{\"isAdmin\":") + (guests.is_admin(account) ? "true}" : "false}")};
  }
  if (auto failure = validate_json_body(body, content_type, 256)) {
    return *failure;
  }
  core::JsonValue input;
  try {
    input = core::parse_json(body);
  } catch (const core::JsonError&) {
    return error(400, "invalid-request");
  }
  if (!input.is_object()) {
    return error(400, "invalid-request");
  }
  const auto* is_admin = input.find("isAdmin");
  if (!is_admin || !is_admin->is_boolean()) {
    return error(400, "invalid-request");
  }
  if (!guests.set_admin(account, is_admin->as_bool())) {
    return error(401, "invalid-token");
  }
  return {200, std::string("{\"isAdmin\":") + (guests.is_admin(account) ? "true}" : "false}")};
}
}  // namespace florr::net
