const FOLLOWUP_WHATSAPP_DISPATCH_URL="https://br-noisy-silence-b270hq10-followupwa.compute.c-6.eu-central-1.aws.neon.tech/";

export function kickFollowupWhatsappDispatch(){
  void fetch(FOLLOWUP_WHATSAPP_DISPATCH_URL,{
    method:"POST",
    headers:{"content-type":"application/json"},
    body:"{}"
  }).catch(()=>undefined);
}
