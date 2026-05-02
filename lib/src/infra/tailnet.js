"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isTailnetIPv4 = isTailnetIPv4;
exports.listTailnetAddresses = listTailnetAddresses;
exports.pickPrimaryTailnetIPv4 = pickPrimaryTailnetIPv4;
exports.pickPrimaryTailnetIPv6 = pickPrimaryTailnetIPv6;
const ip_js_1 = require("../shared/net/ip.js");
const network_interfaces_js_1 = require("./network-interfaces.js");
const TAILNET_IPV4_CIDR = "100.64.0.0/10";
const TAILNET_IPV6_CIDR = "fd7a:115c:a1e0::/48";
function isTailnetIPv4(address) {
    // Tailscale IPv4 range: 100.64.0.0/10
    // https://tailscale.com/kb/1015/100.x-addresses
    return (0, ip_js_1.isIpInCidr)(address, TAILNET_IPV4_CIDR);
}
function isTailnetIPv6(address) {
    // Tailscale IPv6 ULA prefix: fd7a:115c:a1e0::/48
    // (stable across tailnets; nodes get per-device suffixes)
    return (0, ip_js_1.isIpInCidr)(address, TAILNET_IPV6_CIDR);
}
function listTailnetAddresses() {
    const ipv4 = [];
    const ipv6 = [];
    for (const { address, family } of (0, network_interfaces_js_1.listExternalInterfaceAddresses)((0, network_interfaces_js_1.readNetworkInterfaces)())) {
        if (family === "IPv4" && isTailnetIPv4(address)) {
            ipv4.push(address);
        }
        if (family === "IPv6" && isTailnetIPv6(address)) {
            ipv6.push(address);
        }
    }
    return { ipv4: [...new Set(ipv4)], ipv6: [...new Set(ipv6)] };
}
function pickPrimaryTailnetIPv4() {
    return listTailnetAddresses().ipv4[0];
}
function pickPrimaryTailnetIPv6() {
    return listTailnetAddresses().ipv6[0];
}
