import { createCdpAuthHeaders } from "@coinbase/x402";

const id1 = "456ef948-8614-46d3-8fdd-3d5e1979bf15";
const secret1 = "vVk5Dc6TFZ6YV6FfM1yRGb/i/qFyWZBbsSuFzLTvQEkp7EZ4COF04pTqm09Ak+jmdX73MjjOYsG366Q+1swNVg==";

async function main() {
  try {
    const authFactory = createCdpAuthHeaders(id1, secret1);
    const headers = await authFactory();
    
    console.log("Headers generated!");

    const res = await fetch("https://api.cdp.coinbase.com/platform/v2/x402/supported", {
      headers: headers.supported
    });

    console.log("Status:", res.status, res.statusText);
    const text = await res.text();
    console.log("Body:", text);
  } catch (e) {
    console.error("Error:", e);
  }
}

main();
