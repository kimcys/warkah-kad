import { resolveWording } from "@warkah/card-kit";
import { choiceGroup } from "../../vendor/warkah-ui/index.js";
import { h } from "./dom.js";
import { uiField } from "./ui.js";

export function wordingEditor(read, commit, redraw) {
  const draft = read(), settings = draft.host?.wording;
  const en = draft.lang === "en";
  const l = (ms, english) => en ? english : ms;
  const save = (patch, refresh = false) => {
    commit({host:{wording:patch}});
    if (refresh) {
      const control=document.activeElement;
      const panel=control?.closest(".wui-panel");
      const index=panel ? [...panel.querySelectorAll("input, select, textarea")].indexOf(control) : -1;
      const parent=panel?.parentElement;
      redraw();
      if (index>=0) parent?.querySelectorAll(".wui-panel input, .wui-panel select, .wui-panel textarea")[index]?.focus({preventScroll:true});
    }
  };
  if (!settings) return h("button",{type:"button",class:"btn light",onclick:()=>save({mode:"general",
    ...(draft.host?.parents?.length ? {hosts:"custom",hostLine:draft.host.parents.join("\n").slice(0,140)} : {})},true)},
    l("Cuba teks baharu (Umum)","Try new wording (General)"));
  const w = resolveWording(draft);
  const mode = w.mode;
  function field(key,label,max,shared=false,placeholder="") {
    return uiField({label,as:max>100?"textarea":"input",value:shared ? settings[key] || "" : w[key],
      inputProps:{maxlength:max,dir:"auto",placeholder,rows:3},
      onInput:value=>save(shared ? {[key]:value} : {[mode]:{[key]:value}})}).el;
  }
  const check = (key,label) => h("label",{},h("input",{type:"checkbox",checked:w[key],
    onchange:e=>save({[mode]:{[key]:e.target.checked}},true)})," ",label);
  const choices = [["general",l("Umum","General")],["islamic",l("Islamik","Islamic")],["custom",l("Tulis sendiri","Write my own")]];
  return h("section",{class:"wui-panel"},
    uiField({label:l("Bahasa kad","Card language"),as:"select",value:en?"en":"ms",
      options:[{value:"ms",label:"Bahasa Melayu"},{value:"en",label:"English"}],
      onInput:lang=>{commit({lang});redraw();}}).el,
    choiceGroup(h,{label:l("Gaya jemputan","Invitation wording"),value:mode,
      choices:choices.map(([id,title])=>[id,title,id==="custom" ? l("Sunting semua baris di bawah.","Edit each line below.") :
        resolveWording({...draft,host:{wording:{...settings,mode:id}}}).invitation]),
      onChange:id=>save({mode:id},true)}),
    field("title",l("Nama majlis","Ceremony title"),60,true,w.title),
    field("alternate",l("Nama dalam tulisan lain (pilihan)","Names in another script (optional)"),120,true,"慧敏 & அருண்"),
    uiField({label:l("Tuan rumah","Hosts"),as:"select",value:settings.hosts || "couple",
      options:[["couple",l("Pasangan sahaja","Couple only")],["family",l("Keluarga kami","Our families")],["custom",l("Nama keluarga atau wakil","Family names or representatives")]].map(([value,label])=>({value,label})),
      onInput:hosts=>save({hosts},true)}).el,
    settings.hosts==="custom" && field("hostLine",l("Nama tuan rumah","Host names"),140,true),
    check("bismillah",l("Papar Bismillah","Show Bismillah")),
    field("greeting",l("Salam pembuka","Greeting"),80),
    field("invitation",l("Ayat jemputan","Invitation"),240),
    field("thanks",l("Ucapan terima kasih","Closing message"),240),
    check("hijri",l("Papar tarikh Hijri","Show Hijri date")),
    !w.hijri && field("secondary",l("Tarikh kedua (pilihan)","Additional date (optional)"),60,true));
}
