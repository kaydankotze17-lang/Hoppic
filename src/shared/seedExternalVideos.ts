/**
 * @file src/shared/seedExternalVideos.ts
 * @description Compact, HTTP-200 verified real Coub native MP4 seed catalog
 * bundled directly for Cloudflare Workers and fresh databases so /api/feed
 * never returns an empty screen when external-catalog.jsonl is unavailable.
 */

import type { VideoRecord } from './types';

export interface SeedExternalVideoEntry {
  id: string;
  t: string;
  h: string[];
  s: string;
  v: string;
  p: string;
  d: number;
  u: string;
  pl: string;
  a?: string;
  sa: string;
}

export const SEED_EXTERNAL_VIDEOS: readonly SeedExternalVideoEntry[] = [
  {
    "id": "vid_ext_5b719456feef1f",
    "t": "Balla.?.. No!",
    "h": [
      "meme",
      "funny",
      "viral",
      "legacy",
      "nevergonnagiveyouup",
      "pop"
    ],
    "s": "Coub · sergomustdie",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/c6fa35953c2/9a73efc6e06d05be136e8/muted_mp4_big_size_1593355640_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/93be264f3a1/7674458c0aa6ca7816c45/1489465762_00026.jpg",
    "d": 8,
    "u": "https://coub.com/view/slta6",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/ba3f879b887/261d35bb3ba5e43939c8d/1605587063_med_1489465748_med.mp3",
    "sa": "Coub (sergomustdie)"
  },
  {
    "id": "vid_ext_39217ea535a7ff",
    "t": "Bad Bitch",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "anime",
      "animecoub",
      "amv"
    ],
    "s": "Coub · RIFF",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/f2e9bd34bb2/9d1fd71286388106cae01/muted_mp4_big_size_1568250954_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/e983313661a/1ababa710b573b98131d7/1529915992_00012.jpg",
    "d": 4,
    "u": "https://coub.com/view/1a3wq7",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/9944d0e6cc4/7a42054e16b8ae3c735ac/1605620279_med_1529915987_med.mp3",
    "sa": "Coub (RIFF)"
  },
  {
    "id": "vid_ext_09bfd7d957c778",
    "t": "be careful",
    "h": [
      "educational",
      "science",
      "explained",
      "valerian",
      "valerianfilm",
      "film"
    ],
    "s": "Coub · Couboy",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/bcc201e3f9b/462ffcfc40764cdf211d2/muted_mp4_big_size_1568186040_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/2bcd150e461/5ab79ec07c1c34d523609/1516660362_00031.jpg",
    "d": 10,
    "u": "https://coub.com/view/12dd5o",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/bcf767e1c6d/06752d9254bd3166d9030/1605627872_med_1516660355_med.mp3",
    "sa": "Coub (Couboy)"
  },
  {
    "id": "vid_ext_8c47884cca284c",
    "t": "Malenia Blade of Miquella - Speed Art #Photoshop",
    "h": [
      "trending",
      "clips",
      "explore",
      "nedrugaya",
      "speedart",
      "speedartphotoshop"
    ],
    "s": "Coub · nedrugaya",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/5cea81c8ba6/ddaf0f15245836db24723/muted_mp4_big_size_1650642132_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/405e7332d82/05fe64ae14de115dcb217/big_1650642163_00063.jpg",
    "d": 20,
    "u": "https://coub.com/view/324jpp",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/44d4fc6ccca/7a0cd19896b72e9d6eb8c/1650642154_mp3-med.mp3",
    "sa": "Coub (nedrugaya)"
  },
  {
    "id": "vid_ext_473a9c330bfbf4",
    "t": "Party rock Cantina Band",
    "h": [
      "meme",
      "funny",
      "viral",
      "baglee",
      "bandexpert",
      "cantinaband"
    ],
    "s": "Coub · Grishka Nechaev",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/97a8f5e0fd6/51fe1de1eaa085e6fc665/muted_mp4_big_size_1567684439_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/5aa7b4d4eb1/3773a43059c033e09614d/big_1673214006_1qa9hq4_1471634557_1386173133_00024.jpg",
    "d": 8,
    "u": "https://coub.com/view/188q5e68",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/a1afe679b67/8a7cbaa2b1b30581f59ef/1605396749_med_1470862272_med.mp3",
    "sa": "Coub (Grishka Nechaev)"
  },
  {
    "id": "vid_ext_52762da0f1451c",
    "t": "Nightcore - SAD!",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "lyrics",
      "music",
      "nightcorelyrics"
    ],
    "s": "Coub · Hermit",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/12681f25c70/947d774ce48dcfdd98cad/muted_mp4_big_size_1572993420_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/427c2991d92/cd94f6ae961d88a0b2e1a/1572993427_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2414qt",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/456a3ffb5c2/2f9ab0c8520c79927c125/1605696188_med_1572993420_med.mp3",
    "sa": "Coub (Hermit)"
  },
  {
    "id": "vid_ext_da594f96349832",
    "t": "Letourneau g175 tree crusher",
    "h": [
      "educational",
      "science",
      "explained",
      "rgletourneau",
      "heavyequipment",
      "constructionequipment"
    ],
    "s": "Coub · War Never Changes",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/c10b0570e7b/ff1c11b812617e15e14f8/muted_mp4_big_size_1592479304_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/f7083598925/869487d4ce3015e5af341/1592479356_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2fjrhh",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/864207f9b3e/616b5cd2acab39e4f8c5a/1605685583_med_1592479337_med.mp3",
    "sa": "Coub (War Never Changes)"
  },
  {
    "id": "vid_ext_a147ccdd427a24",
    "t": "level even",
    "h": [
      "trending",
      "clips",
      "explore",
      "3danimation",
      "3d",
      "animation"
    ],
    "s": "Coub · Culben Calman",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/337532278a6/3edbd2c86d66a9d3c1d51/muted_mp4_big_size_1667219919_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/f4b4a14ed7c/7d517c6ad747c0c1b09c8/big_1667219938_00020.jpg",
    "d": 6,
    "u": "https://coub.com/view/38xxtc",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/fe68e482bca/e7521bc690f9ecc20da8a/1667219934_mp3-med.mp3",
    "sa": "Coub (Culben Calman)"
  },
  {
    "id": "vid_ext_572e837bcb9320",
    "t": "old town bird",
    "h": [
      "meme",
      "funny",
      "viral",
      "rowlet",
      "dontworrybehappy",
      "pure"
    ],
    "s": "Coub · lil-goat",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/5a7d58d31c3/0a1cb855e290fc6aa8180/muted_mp4_big_size_1557764885_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/7ed468b6f23/5637fcb60a582646a54fd/1557764907_00008.jpg",
    "d": 2,
    "u": "https://coub.com/view/1u5j2o",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/0688ff73d2f/1f91f353827437a34e0f8/1605672528_med_1557764900_med.mp3",
    "sa": "Coub (lil-goat)"
  },
  {
    "id": "vid_ext_1ee4a6a355771d",
    "t": "※ Scarred Heart 2.0",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "evangelion",
      "anime",
      "vexaicscarredheart"
    ],
    "s": "Coub · ImakoJP",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/e4db369e864/6b426a73e549ab4aec289/muted_mp4_big_size_1571927017_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/a0f5f0ec61d/db3299abe11840a99517b/1571927063_00024.jpg",
    "d": 7,
    "u": "https://coub.com/view/23dduh",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/14f3c34b8d0/f907c79a7406d26405246/1605694864_med_1571927049_med.mp3",
    "sa": "Coub (ImakoJP)"
  },
  {
    "id": "vid_ext_0e830891fe8acf",
    "t": "Moonset from space",
    "h": [
      "educational",
      "science",
      "explained",
      "nasa",
      "iss",
      "cosmos"
    ],
    "s": "Coub · Mark Frolov",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/d0f62b7b0bc/0d96268273e9b09501105/muted_mp4_big_size_1583433423_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/d5029119f9a/b5b0f1d3f89bffade7046/1583433513_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2a8n2j",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/119e7d0a7c2/2986fa9665affa6f730be/1605707239_med_1583433495_med.mp3",
    "sa": "Coub (Mark Frolov)"
  },
  {
    "id": "vid_ext_bae4347b6bcaf0",
    "t": "#Tyoner SICKBOYSSQUAD - YO MAKER///War Thunder",
    "h": [
      "trending",
      "clips",
      "explore",
      "tyoner",
      "trailer",
      "warthunder"
    ],
    "s": "Coub · Tyoner",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/df539d1b95f/b9c9b365674d8e0fab4c2/muted_mp4_big_size_1584747846_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/167af9e0f48/3df6e5b3abc795221a2ea/1558869416_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/1uxlu3",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/2a5855a8f59/fc7f40fdff59fa4e996c3/1605664522_med_1558869405_med.mp3",
    "sa": "Coub (Tyoner)"
  },
  {
    "id": "vid_ext_d9e19277111d56",
    "t": "Kneeeeeeeeeeeeee!!!111",
    "h": [
      "meme",
      "funny",
      "viral",
      "satire",
      "vr",
      "lade"
    ],
    "s": "Coub · Ivan Lesnik",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/dd55c9e3e34/e3f48b9e44abd51c6d883/muted_mp4_big_size_1597498214_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/6f752e335ef/743f6042086698ab15713/1545031381_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/1jz47r",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/94556c12893/d92dd9c3c47ba47855a03/1605661809_med_1545031373_med.mp3",
    "sa": "Coub (Ivan Lesnik)"
  },
  {
    "id": "vid_ext_0316437e26dad9",
    "t": "True reason #Garfildᶤˢ",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "sololevelingup",
      "sololeveling",
      "sololeveling2"
    ],
    "s": "Coub · ◤𝓐𝔩𝔬𝔫𝔨✟𝔥𝔞𝔱𝔢 ◢",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/f47d6b35ef7/d06c808714c8f176726e7/muted_mp4_big_size_1751881138_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/3e00d7ad3d3/673b53c1462fddab648f0/big_1751881173_00030.jpg",
    "d": 9,
    "u": "https://coub.com/view/49d7rt",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/439c05cd86a/67c0c1435313dba55e766/1751881165_mp3-med.mp3",
    "sa": "Coub (◤𝓐𝔩𝔬𝔫𝔨✟𝔥𝔞𝔱𝔢 ◢)"
  },
  {
    "id": "vid_ext_a69611134aed7e",
    "t": "Mathematics",
    "h": [
      "educational",
      "science",
      "explained",
      "rikeigakoiniochitanodesh",
      "anime"
    ],
    "s": "Coub · Thantal",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/ac881002d05/cfd530ab06b0674c40b2d/muted_mp4_big_size_1582978756_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/88cf3f9907d/47ca2349e52927fe4bb97/1582978764_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/29zdv1",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/a48e4119122/5885f049364f1dab866a4/1605706961_med_1582978756_med.mp3",
    "sa": "Coub (Thantal)"
  },
  {
    "id": "vid_ext_3d92a200552603",
    "t": "When you're stranger",
    "h": [
      "trending",
      "clips",
      "explore",
      "acidrock",
      "alone",
      "amazing"
    ],
    "s": "Coub · Keso Shengelia",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/aae1a14d07c/98b8a62332010de5a6813/muted_mp4_big_size_1611614480_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/0dd57a60732/b72183cdf24f24ab8c24e/1481757613_00007.jpg",
    "d": 2,
    "u": "https://coub.com/view/izjs5",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/65908256b33/475d9186f49021e8be8a6/1605563807_med_1481757598_med.mp3",
    "sa": "Coub (Keso Shengelia)"
  },
  {
    "id": "vid_ext_dd5b16884c57fc",
    "t": "Homie-shark.",
    "h": [
      "meme",
      "funny",
      "viral",
      "homie",
      "bro",
      "bruh"
    ],
    "s": "Coub · Alexander Sapin",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/d436c8f5b24/091291a1bba8f3ad5ee02/muted_mp4_big_size_1612795519_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/cb2e99952bb/ba3568b7ec8c2ad254944/big_1612795548_00028.jpg",
    "d": 9,
    "u": "https://coub.com/view/2owgfe",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/6735b1832d7/01ec41d01f4c2055246b5/1612795536_mp3-med.mp3",
    "sa": "Coub (Alexander Sapin)"
  },
  {
    "id": "vid_ext_5dd60459ed4dc8",
    "t": "Chainsaw Man - AMV",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "chainsawman",
      "anime",
      "amv"
    ],
    "s": "Coub · RigidMouse",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/2158279c4d4/0a1f1d2794af58bdf562a/muted_mp4_big_size_1613386400_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/5d6bf460bd9/18e42ae2c65874fa72bee/big_1613386428_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2p59nb",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/40b4b67c297/7e0aac4e37131eed9c303/1613386419_mp3-med.mp3",
    "sa": "Coub (RigidMouse)"
  },
  {
    "id": "vid_ext_38a95d0320d5bf",
    "t": "Engineers are great people",
    "h": [
      "educational",
      "science",
      "explained",
      "anime",
      "thewindrises",
      "anime90s"
    ],
    "s": "Coub · El Ryuzaki",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/fd567613e1c/9ab2af1f9568a7de9fd9c/muted_mp4_big_size_1681507889_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/48554226c27/6c9b8e2508217e880aa90/big_1681507912_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/3b81co",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/73dd4fa6afa/b360ff3a9fd9f6ee0f65a/1681507905_mp3-med.mp3",
    "sa": "Coub (El Ryuzaki)"
  },
  {
    "id": "vid_ext_5337ee56b0f321",
    "t": "Relaxing city",
    "h": [
      "trending",
      "clips",
      "explore",
      "cinemagraph",
      "videos",
      "compilation"
    ],
    "s": "Coub · Dr.Berecz",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/e8d090a79a8/7b8dd549d35a6be4f06c1/muted_mp4_big_size_1571251419_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/eea93d52e4d/2fb616120d5195791cf40/1571251482_00026.jpg",
    "d": 8,
    "u": "https://coub.com/view/22yfza",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/95ea001f53e/1798f1f136c48f19845a7/1605693857_med_1571251460_med.mp3",
    "sa": "Coub (Dr.Berecz)"
  },
  {
    "id": "vid_ext_1f3b9f7ef61f58",
    "t": "Soros György szerint ezt a kerítést is le kell bontani",
    "h": [
      "meme",
      "funny",
      "viral",
      "troll",
      "hobbit",
      "kerts"
    ],
    "s": "Coub · Tomanovics Gergely",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/18517921c6a/ddd51d4d1556b0a199869/muted_mp4_big_size_1568252445_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/f479052e16c/418ff252c2845f5112307/1530223587_00027.jpg",
    "d": 9,
    "u": "https://coub.com/view/1aajtp",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/9ea781c3126/8862e36f847dfb0afce61/1605620670_med_1530223581_med.mp3",
    "sa": "Coub (Tomanovics Gergely)"
  },
  {
    "id": "vid_ext_9d37490f76aae4",
    "t": "Don’t like",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "demonslayer",
      "kimetsunoyaiba",
      "tanjirokamado"
    ],
    "s": "Coub · GENKAI EDIT",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/5775c0d9457/f99dd55944450c29adb54/muted_mp4_big_size_1761075424_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/0834d97ad90/63adacf93e32d2631b364/big_1761075437_00023.jpg",
    "d": 7,
    "u": "https://coub.com/view/4a1vtm",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/b0807e6bc7c/7c85f2f3b4d157341be7d/1761075425_mp3-med.mp3",
    "sa": "Coub (GENKAI EDIT)"
  },
  {
    "id": "vid_ext_0786c465eedb04",
    "t": "Paranal observatory (song: Alluniar - Miracle)",
    "h": [
      "educational",
      "science",
      "explained",
      "songalluniarmiracle",
      "alluniar",
      "miracle"
    ],
    "s": "Coub · Doroteya",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/87e2c0ffbaf/8f4ededfa646badf8850d/muted_mp4_big_size_1689020065_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/dec65868a40/dcce8dcd659f636f04b13/big_1689020098_00063.jpg",
    "d": 20,
    "u": "https://coub.com/view/3c1uhu",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/aac9fb01405/ef9be883b69bd6ab75d57/1689020083_mp3-med.mp3",
    "sa": "Coub (Doroteya)"
  },
  {
    "id": "vid_ext_a4ace2c5895970",
    "t": "MOJEH Cover Story Fashion Film 2020 | Directed by VIVIENNE & TAMAS",
    "h": [
      "trending",
      "clips",
      "explore",
      "fashionfilm",
      "fashionfilms",
      "tamassabo"
    ],
    "s": "Coub · VenusianSilhouettes",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/56f84df44be/b3a25f02aafada8807258/muted_mp4_big_size_1625180206_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/fd9f331a310/425c5eb82a1831709ed0f/big_1625180215_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2tqu3f",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/6942a185a6a/455db3c29e12be73adff0/1625180207_mp3-med.mp3",
    "sa": "Coub (VenusianSilhouettes)"
  },
  {
    "id": "vid_ext_9d330860b88513",
    "t": "UhUhUhU",
    "h": [
      "meme",
      "funny",
      "viral",
      "eleprimer",
      "sports",
      "wtf"
    ],
    "s": "Coub · Light Tuesday",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/ed46b775345/9864c297c5aa0f449884d/muted_mp4_big_size_1568215811_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/4661ed4fab9/66930a15da73e2c1f8bcf/1522769083_00012.jpg",
    "d": 4,
    "u": "https://coub.com/view/15v529",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/4f829950ca4/d82e7f384cba91ca09706/1605644307_med_1522769079_med.mp3",
    "sa": "Coub (Light Tuesday)"
  },
  {
    "id": "vid_ext_92526f281fb8b7",
    "t": "Jump Force got us like",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "jumpforce",
      "bandainamcoentertainment",
      "ad"
    ],
    "s": "Coub · .hunter",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/ddeb5e87a48/4df57a392983b9678d229/muted_mp4_big_size_1549808685_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/d391681cf62/f7b35ab650f125d9abf25/1549808693_00021.jpg",
    "d": 7,
    "u": "https://coub.com/view/1nyu2u",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/cec6a1f5e17/511db6465a78ba2e07ae3/1605671758_med_1549808686_med.mp3",
    "sa": "Coub (.hunter)"
  },
  {
    "id": "vid_ext_3aa3d1e41e0e33",
    "t": "Shark Tale",
    "h": [
      "educational",
      "science",
      "explained",
      "nature",
      "sharks"
    ],
    "s": "Coub · Alice Litinskaya",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/8547e3c964c/6de37681e9f844aec0843/muted_mp4_big_size_1573910106_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/4ade545cfcb/4a3f90d837583dc6a621b/1541055642_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/u8wyt",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/156d5b83047/8d0283d33314ecd39d4ba/1605597877_med_1541055612_med.mp3",
    "sa": "Coub (Alice Litinskaya)"
  },
  {
    "id": "vid_ext_c797dc3827e202",
    "t": "Guitar Moves with Keith Richards: \"There's Two Sides to Every Story\" (Part 1)",
    "h": [
      "trending",
      "clips",
      "explore",
      "keithrichards",
      "therollingstones",
      "rollingstones"
    ],
    "s": "Coub · youpy",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/5378d337a03/aa6c94a3ffe732a945265/muted_mp4_big_size_1588468923_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/25456ec4cd6/328de1d3df17c1caa7784/1588468936_00029.jpg",
    "d": 9,
    "u": "https://coub.com/view/2dcblr",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/3e3e5bd1d59/3e798a5c5ff68c9099050/1605694687_med_1588468923_med.mp3",
    "sa": "Coub (youpy)"
  },
  {
    "id": "vid_ext_799c93f71cab74",
    "t": "ohhhhhhhhhhhhhhhhhhhhhh",
    "h": [
      "meme",
      "funny",
      "viral",
      "memes",
      "compilation",
      "dank"
    ],
    "s": "Coub · weird dude",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/cbd26e27024/0a48d0086ac25bab5cd96/muted_mp4_big_size_1598262174_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/2e9dd8cd3bb/2b6f2054dea856dc2f892/1598262184_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2iec3f",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/36b3a93d8d2/65ad3d4b8d05cd8e2ccee/1607277947_med_1598262174_med.mp3",
    "sa": "Coub (weird dude)"
  },
  {
    "id": "vid_ext_6be638d378420d",
    "t": "PUppY| Shockproof (What Happened (Tha Trickaz Remix))",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "17",
      "177",
      "178"
    ],
    "s": "Coub · Puppy",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/e0eac036d83/535a45056e19197cfdc99/muted_mp4_big_size_1568149297_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/9ffa54cb877/04656e8b16de4f4e98270/1506096183_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/xw08i",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/6689815fb31/e457d4e3675b3c234b7b5/1605570269_med_1506096153_med.mp3",
    "sa": "Coub (Puppy)"
  },
  {
    "id": "vid_ext_38f06d9eceb9fb",
    "t": "Zeus??",
    "h": [
      "educational",
      "science",
      "explained",
      "anathema",
      "transformer",
      "electricity"
    ],
    "s": "Coub · noob cod player",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/e1e1037a741/2ce00cefde7be2a4ee143/muted_mp4_big_size_1623907479_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/f76db4ae9e3/0a66d629111a59954df10/big_1623907501_00024.jpg",
    "d": 8,
    "u": "https://coub.com/view/2t989p",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/1ea0cc8b1c9/888ea9bd1710756013cde/1623907496_mp3-med.mp3",
    "sa": "Coub (noob cod player)"
  },
  {
    "id": "vid_ext_aa02e8af6c45a7",
    "t": "Going dark",
    "h": [
      "trending",
      "clips",
      "explore",
      "cod",
      "modernwarfare",
      "nightvision"
    ],
    "s": "Coub · Nyakas Péter",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/09089f0e4b7/0f99fdd63614572f3f929/muted_mp4_big_size_1589656462_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/111ab8f5bc6/92fccdc50ff6f707f9163/1589656472_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2e15yb",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/5c70711ad51/82965ea4668099b9c64ca/1605690761_med_1589656462_med.mp3",
    "sa": "Coub (Nyakas Péter)"
  },
  {
    "id": "vid_ext_657967afb0faa5",
    "t": "killed anime",
    "h": [
      "meme",
      "funny",
      "viral",
      "anime",
      "killedanime",
      "animememes"
    ],
    "s": "Coub · DisFey Official",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/2572188e07a/ee0c11dbae6a65df0a5ef/muted_mp4_big_size_1611957340_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/19e193f43a5/84e80ece449f841226c8c/big_1611957345_00026.jpg",
    "d": 8,
    "u": "https://coub.com/view/2ojt7y",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/f1b9137b9ea/9a55e0ba8cb19b74af3f3/1611957341_mp3-med.mp3",
    "sa": "Coub (DisFey Official)"
  },
  {
    "id": "vid_ext_370e9b0a77607a",
    "t": "Enemy Train",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "1080p",
      "aaron",
      "alfredmolina"
    ],
    "s": "Coub · razberemsja",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/e6e93795776/247d6283259ed93725d86/muted_mp4_big_size_1568124718_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/d637be7e745/ac3f3f19b0935cfcf5e44/1498862181_00015.jpg",
    "d": 5,
    "u": "https://coub.com/view/vie4i",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/3b80b47fa23/3ebe9fa2aa70ca9ca1547/1605607034_med_1498862173_med.mp3",
    "sa": "Coub (razberemsja)"
  },
  {
    "id": "vid_ext_9de2da3051a4da",
    "t": "scope with thermal imager",
    "h": [
      "educational",
      "science",
      "explained",
      "scope",
      "thermal",
      "imager"
    ],
    "s": "Coub · Sunday",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/da64892a331/709cc4962aad74fb0db06/muted_mp4_big_size_1601935887_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/2ceea5da722/3b334ecb3ab61a00b4878/1601935891_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2k2ha1",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/45f6b377653/7db66dd6c68ef40cca4e0/1601935887_mp3-med.mp3",
    "sa": "Coub (Sunday)"
  },
  {
    "id": "vid_ext_817d12e106029f",
    "t": "What the f?",
    "h": [
      "trending",
      "clips",
      "explore",
      "eldenring",
      "willsmith",
      "chrisrock"
    ],
    "s": "Coub · Albert",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/9516eaf0789/87b7f0e4ae876684f8cb2/muted_mp4_big_size_1648837310_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/57cb116e642/2784df95573a2143254a2/big_1648837317_00031.jpg",
    "d": 10,
    "u": "https://coub.com/view/31njtu",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/70824258237/65174efb73f029a333d26/1648837311_mp3-med.mp3",
    "sa": "Coub (Albert)"
  },
  {
    "id": "vid_ext_d6074f598005d2",
    "t": "Russian soul... х5 [ч.8]",
    "h": [
      "meme",
      "funny",
      "viral",
      "spongebob",
      "reflex",
      "nonstop"
    ],
    "s": "Coub · Dushevnobol'noy...",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/cb09fbe4485/a90000c787e29ef8e11d3/muted_mp4_big_size_1583540405_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/7ccf1202239/2e4a013bb322f8f9bb8d2/1537096192_00030.jpg",
    "d": 9,
    "u": "https://coub.com/view/1c21sb",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/67151133037/54fe6e05cfcfebd0c4ffc/1605615179_med_1537096185_med.mp3",
    "sa": "Coub (Dushevnobol'noy...)"
  },
  {
    "id": "vid_ext_8575e205d147ed",
    "t": "Shiver me niggers",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "onepiece",
      "wtf"
    ],
    "s": "Coub · Koridai011",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/ac33113ab47/4df67c4ada6133d0f7312/muted_mp4_big_size_1575324893_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/010a97dbf27/8453d38a8cf91e5c52050/1551998063_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/1puvmf",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/1d4ddd206bf/162fbc4408e3e0872b923/1605676722_med_1551998055_med.mp3",
    "sa": "Coub (Koridai011)"
  },
  {
    "id": "vid_ext_f0281277706872",
    "t": "Stealth - Faint",
    "h": [
      "educational",
      "science",
      "explained",
      "fa18f",
      "f18",
      "super"
    ],
    "s": "Coub · ShalaskaLuna",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/fc02020f0ca/48acccc3a402e801dfd92/muted_mp4_big_size_1660311209_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/de2424ec06f/7316ac06a81e38d7c9cbe/big_1660311221_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/34afvd",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/38c790806f1/edc9af977bb2c1bd875da/1660311216_mp3-med.mp3",
    "sa": "Coub (ShalaskaLuna)"
  },
  {
    "id": "vid_ext_3890e00d97ace2",
    "t": "Old memes",
    "h": [
      "trending",
      "clips",
      "explore",
      "battersstoch",
      "memes",
      "funny"
    ],
    "s": "Coub · Batters stoch",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/eab7f20ed5e/90d05c78f1ec231ee3bd7/muted_mp4_big_size_1657990701_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/2cd6bf3e9d0/9c043a5711268f4aaae32/big_1657990714_00029.jpg",
    "d": 9,
    "u": "https://coub.com/view/33sy7l",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/223163d25cc/ca8de6c0d1a0ecd0260f7/1657990703_mp3-med.mp3",
    "sa": "Coub (Batters stoch)"
  },
  {
    "id": "vid_ext_a36a97c100bccd",
    "t": "tvrd_2608162355",
    "h": [
      "meme",
      "funny",
      "viral",
      "80s",
      "8bit",
      "animation"
    ],
    "s": "Coub · tverd",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/aea14b640ea/68b6a6bf67a44bb450d75/muted_mp4_big_size_1567915761_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/63ee89c7971/24c763c0d2e2783d4855d/1472245420_00019.jpg",
    "d": 6,
    "u": "https://coub.com/view/efa88",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/b8116f89793/f5b8141042e245c23c324/1605516671_med_1472245375_med.mp3",
    "sa": "Coub (tverd)"
  },
  {
    "id": "vid_ext_20ac2085016a73",
    "t": "Obito",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "anime",
      "animecoub",
      "top"
    ],
    "s": "Coub · 悲哀 Crow 痛み",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/89f1c7a9573/daea796bd8ece2fed9305/muted_mp4_big_size_1616364971_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/86d71f5564b/7f3ad2ceb52797333d8d8/big_1616364985_00029.jpg",
    "d": 9,
    "u": "https://coub.com/view/2qbjj5",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/578e69f52db/929ce2be64585a478f8c0/1616364979_mp3-med.mp3",
    "sa": "Coub (悲哀 Crow 痛み)"
  },
  {
    "id": "vid_ext_908eec7a6d67ee",
    "t": "War Thunder but it's for PS1",
    "h": [
      "educational",
      "science",
      "explained",
      "warthunder",
      "demake",
      "wt"
    ],
    "s": "Coub · Raymond's Gaming Channel",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/3b59e54d86d/1a562cb73c0312d24c345/muted_mp4_big_size_1626832788_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/6cac70d49b8/c24874a95d7065ab11698/big_1626832800_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2ucz4w",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/a537e7fabb7/9d952871016ec438852c9/1626832789_mp3-med.mp3",
    "sa": "Coub (Raymond's Gaming Channel)"
  },
  {
    "id": "vid_ext_ce737480b235c0",
    "t": "Night Hall",
    "h": [
      "trending",
      "clips",
      "explore",
      "gta",
      "gta3",
      "maintheme"
    ],
    "s": "Coub · Byte's Archive",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/42739938c58/d070ab83f53d661b84e1c/muted_mp4_big_size_1573662746_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/eacda190755/ed6565bc9a6cefe3e99c0/1573662798_00009.jpg",
    "d": 3,
    "u": "https://coub.com/view/24f6mg",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/05ed202d660/eceebe8b33aa14e2e05c1/1605696986_med_1573662786_med.mp3",
    "sa": "Coub (Byte's Archive)"
  },
  {
    "id": "vid_ext_311bb0462f2425",
    "t": "JZ AE86 Drifto",
    "h": [
      "meme",
      "funny",
      "viral",
      "driftingae86",
      "drift",
      "drifting"
    ],
    "s": "Coub · Sufrido",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/f51eef3d324/bcb20f52fef33bec98196/muted_mp4_big_size_1595435648_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/413e6c8d9ef/0b18ca74a5b42ef211ba3/1595435687_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2h1it4",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/1d56ddf75e9/b515b20206616e853e2dd/1607345647_med_1595435676_med.mp3",
    "sa": "Coub (Sufrido)"
  },
  {
    "id": "vid_ext_e30da936170dae",
    "t": "You can never break me",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "starwars",
      "music",
      "game"
    ],
    "s": "Coub · Bone",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/0e23e16acbc/95f616bf2813215d64b65/muted_mp4_big_size_1572175798_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/813db68ffe2/036f1dc630dbd8a8eaa1a/1572175848_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/23j6uq",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/a7963be0b2a/1ac3e23a77290ca653a8f/1605695134_med_1572175833_med.mp3",
    "sa": "Coub (Bone)"
  },
  {
    "id": "vid_ext_35b62850e801b3",
    "t": "Beauty of speed and height.",
    "h": [
      "educational",
      "science",
      "explained",
      "top15",
      "topunbelievable",
      "lowaltitude"
    ],
    "s": "Coub · 2nd Accident",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/48d2822ac3a/ba9cdeb89372a31249fd3/muted_mp4_big_size_1613038716_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/ca1f083e74d/0f45681706aad39eadee6/big_1613038752_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2ozw92",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/beeece38d2c/7ff26e022df659c1cf3a6/1613038741_mp3-med.mp3",
    "sa": "Coub (2nd Accident)"
  },
  {
    "id": "vid_ext_399f0c21766451",
    "t": "Dance Challenge",
    "h": [
      "trending",
      "clips",
      "explore",
      "buzzfeed",
      "buzzfeedvideo",
      "fortnite"
    ],
    "s": "Coub · Mirach",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/cbdd8aca27d/f9f03a18256c0d6c08e61/muted_mp4_big_size_1575144854_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/8cf77799f5e/7d6c0e7096f1b4b71b0fc/1537363800_00016.jpg",
    "d": 5,
    "u": "https://coub.com/view/1emfju",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/1390809f8ef/f2ce87e5cf9a164620079/1605608339_med_1537363792_med.mp3",
    "sa": "Coub (Mirach)"
  },
  {
    "id": "vid_ext_528d0c5fd52f45",
    "t": "Olga Makeeva",
    "h": [
      "meme",
      "funny",
      "viral",
      "twentyonepilotschlorine",
      "cutegirl",
      "cute"
    ],
    "s": "Coub · Rudomitori",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/5b881ed10ce/bcc6c56fa25e1e57761f9/muted_mp4_big_size_1571180142_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/2f5265f2241/6aff590491875f210fae7/1561211048_00022.jpg",
    "d": 7,
    "u": "https://coub.com/view/1wkpl1",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/c599171e70b/6f8e3c1894523f1215f92/1605658149_med_1561211034_med.mp3",
    "sa": "Coub (Rudomitori)"
  },
  {
    "id": "vid_ext_d5f057c7b6ff68",
    "t": "Virtual Reality Chat Cyberpunk",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "vr",
      "virtualreality",
      "glasses"
    ],
    "s": "Coub · Egor Alekseev",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/6c97230e41d/f8fededed7904d9aa4630/muted_mp4_big_size_1573135501_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/87048f3f549/ba3183708000e81565db0/1547548807_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/1m0l4z",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/38aca51338d/07e3a18d8f5162c73e26f/1605667015_med_1547548796_med.mp3",
    "sa": "Coub (Egor Alekseev)"
  },
  {
    "id": "vid_ext_f0e6d1d23012aa",
    "t": "Low Pass Su-33",
    "h": [
      "educational",
      "science",
      "explained",
      "airforce",
      "aircraft",
      "army"
    ],
    "s": "Coub · AlexXx",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/0e44bfdad66/36999fca3fb4882d947e5/muted_mp4_big_size_1567897266_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/f63cdad8ac0/40d64dea51604ed7400b2/1466231325_00020.jpg",
    "d": 6,
    "u": "https://coub.com/view/d1oj5",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/3b8a0812242/f333810d091cfa2286f98/1605498103_med_1466231142_med.mp3",
    "sa": "Coub (AlexXx)"
  },
  {
    "id": "vid_ext_580112896f8375",
    "t": "Knight Turk",
    "h": [
      "trending",
      "clips",
      "explore",
      "clinic",
      "turk",
      "recou"
    ],
    "s": "Coub · Vladimir Bogomazov",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/3cc3220cae7/0a5fa184363248f351e3d/muted_mp4_big_size_1583010873_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/328ae1a82d4/51678850df3354e8657df/1520094330_00016.jpg",
    "d": 5,
    "u": "https://coub.com/view/149opf",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/6f8606c07c3/527956e4b9db3acece3a7/1605635745_med_1520094322_med.mp3",
    "sa": "Coub (Vladimir Bogomazov)"
  },
  {
    "id": "vid_ext_28596c24ca7f57",
    "t": "What Is Love 愛とは何か",
    "h": [
      "meme",
      "funny",
      "viral",
      "genkisudo",
      "haveaniceday",
      "worldorder"
    ],
    "s": "Coub · Mishko Eagle",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/0582dd6a424/40422a384a21d7326fb05/muted_mp4_big_size_1569757392_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/9e0ad2bb803/4b2c296732934c29b2a0b/1556825762_00027.jpg",
    "d": 8,
    "u": "https://coub.com/view/izs51",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/4e402fb39f6/b6ace960d2d714f812679/1605563886_med_1556825738_med.mp3",
    "sa": "Coub (Mishko Eagle)"
  },
  {
    "id": "vid_ext_19731ff57d7ac6",
    "t": "Intrusion",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "anime",
      "animemusicvideo",
      "releasethespyce"
    ],
    "s": "Coub · Quadra",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/bdd6f6396f9/0f2a1ea0e2c72f1371f76/muted_mp4_big_size_1569593411_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/9e5ac5e9cdf/71330ec13b6cbfca58c08/1539100745_00030.jpg",
    "d": 9,
    "u": "https://coub.com/view/1fsay6",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/8084bfdb139/4f9535f68a2318b061d88/1605604935_med_1539100737_med.mp3",
    "sa": "Coub (Quadra)"
  },
  {
    "id": "vid_ext_0937eb835b4201",
    "t": "spacex-crew-dragon 2020 may 31",
    "h": [
      "educational",
      "science",
      "explained",
      "spacex",
      "falconheavy",
      "elonmusk"
    ],
    "s": "Coub · Kalandor",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/4384c5559bb/f5312a440dd7bc28fff7f/muted_mp4_big_size_1590950596_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/52ed39b80fb/6eda8f0a791e6772b1330/1590950618_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2eqwl5",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/ea9d14221c7/e6d856d6fb8d70bd9dd88/1605686931_med_1590950605_med.mp3",
    "sa": "Coub (Kalandor)"
  },
  {
    "id": "vid_ext_494a34ba8f4c2e",
    "t": "Snoof halation",
    "h": [
      "trending",
      "clips",
      "explore",
      "crossover",
      "deathsound",
      "explained"
    ],
    "s": "Coub · Kabukimonogatari",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/cefaaca6f9a/a62d60d1ae0b301d572b5/muted_mp4_big_size_1483403519_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/f6118c26c14/0ab646655d632b528e2f8/1483403524_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/lx0n7",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/d3d2e8089d1/f7f06d416a8c0245e5aa3/1605569870_med_1483403519_med.mp3",
    "sa": "Coub (Kabukimonogatari)"
  },
  {
    "id": "vid_ext_db52bc58a4c99a",
    "t": "Plankton Will talk to you anyway he wants",
    "h": [
      "meme",
      "funny",
      "viral",
      "roasted",
      "plankton",
      "spongebobsquarepants"
    ],
    "s": "Coub · Inaudible Screeching",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/36356047101/caedd3ebbc8e5ac9d6b00/muted_mp4_big_size_1515814868_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/7ae9f7bf0aa/d188630963cb61c22eb69/1515814875_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/11ws15",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/442351c1659/9358f034b118d0328748e/1605626133_med_1515814869_med.mp3",
    "sa": "Coub (Inaudible Screeching)"
  },
  {
    "id": "vid_ext_ad6f8fed8a4627",
    "t": "Hit me baby one more time (sound fixed)",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "comics",
      "dc",
      "thedarktower"
    ],
    "s": "Coub · Irgum Smith",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/c6b054ed0d4/784e250fd20d298d7a7cc/muted_mp4_big_size_1576055642_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/c9b332cefd3/e6bad3b46a8c7286255ba/1576055657_00024.jpg",
    "d": 7,
    "u": "https://coub.com/view/25scu8",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/314f793cef8/76c34145143b5e1088ffb/1605700173_med_1576055652_med.mp3",
    "sa": "Coub (Irgum Smith)"
  },
  {
    "id": "vid_ext_48971045b66ba0",
    "t": "SpaceX Iridium 4 Launch from Alhambra, CA",
    "h": [
      "educational",
      "science",
      "explained",
      "spacex",
      "elonmusk",
      "california"
    ],
    "s": "Coub · Mark Frolov",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/fb51751b485/fb49ad4cac6cced77c09a/muted_mp4_big_size_1583531296_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/9103642cf80/b422f7d4a4ca3d9113c64/1583531374_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2aar9u",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/a938337a744/f174fa9b07cfbc3f884cf/1605704956_med_1583531356_med.mp3",
    "sa": "Coub (Mark Frolov)"
  },
  {
    "id": "vid_ext_603cc99cc33e95",
    "t": "Tom Waits - Blue Valentines 💙💙",
    "h": [
      "trending",
      "clips",
      "explore",
      "coffee",
      "and",
      "cigarettes"
    ],
    "s": "Coub · U2",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/b28bd2b7ece/ca122751299bcc453504e/muted_mp4_big_size_1676408008_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/0ace90d6bdc/13ec73794c59adb002a36/big_1676408069_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/3ah6kg",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/7640cf6c418/8993eeef5028c6d4bf188/1676408062_mp3-med.mp3",
    "sa": "Coub (U2)"
  },
  {
    "id": "vid_ext_4cbdb0a4f4d6da",
    "t": "OUR SHIGANSHINA",
    "h": [
      "meme",
      "funny",
      "viral",
      "shingekinokyojin",
      "anime",
      "hellmarch"
    ],
    "s": "Coub · Kapitan Baylok",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/22aae2d8c1b/f2d6f9c91b07af2212340/muted_mp4_big_size_1642371603_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/e8e4d2ae0e9/0e8ed20aa3f9bae9f8086/big_1642371631_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2zrd89",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/263920089ad/8adfb3a44844f09a35319/1642371623_mp3-med.mp3",
    "sa": "Coub (Kapitan Baylok)"
  },
  {
    "id": "vid_ext_b0a939a2d5653a",
    "t": "#behindthescenes 'Transformer-remrofsnaT'",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "ilm",
      "visualeffects",
      "transformersageofextinct"
    ],
    "s": "Coub · Behind the Scenes",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/c18b7668f4b/536299fe2ae9a3dade51c/muted_mp4_big_size_1567748050_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/8c905660fd4/fc835446c3806f4ee38cc/1421943292_00027.jpg",
    "d": 8,
    "u": "https://coub.com/view/4q43n",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/bdcab83dc6e/5d569061521acde3b827e/1605441546_med_1446002870_med.mp3",
    "sa": "Coub (Behind the Scenes)"
  },
  {
    "id": "vid_ext_72f921b0e53c9c",
    "t": "BMP-2M \"Berezhok\" Combat Module - Infantry Fighting Vehicle (IFV)",
    "h": [
      "educational",
      "science",
      "explained",
      "bmp",
      "syria",
      "war"
    ],
    "s": "Coub · AuRbI1994",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/53579c31ff9/0bccec180dfe105d7f7e7/muted_mp4_big_size_1582475663_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/f7a0b741588/593e8b65712576904844e/1582475726_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/29p0fu",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/93bc016feb8/4a6bad5b521e95c2184fa/1605708523_med_1582475710_med.mp3",
    "sa": "Coub (AuRbI1994)"
  },
  {
    "id": "vid_ext_77b33ffe52bc14",
    "t": "Away from the hustle and bustle",
    "h": [
      "trending",
      "clips",
      "explore",
      "cirrusminordissolve",
      "cirrusminor",
      "dissolve"
    ],
    "s": "Coub · Without memories",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/f090a4f2b87/c8269d3731ea119ace1cf/muted_mp4_big_size_1594725690_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/39854cbd40b/01ae5e533d0011d83603d/1594725745_00022.jpg",
    "d": 7,
    "u": "https://coub.com/view/2goyjk",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/0007be9ef6d/dcadab3d9aa2fe83c5a24/1605679968_med_1594725730_med.mp3",
    "sa": "Coub (Without memories)"
  },
  {
    "id": "vid_ext_9ee73b31735fb3",
    "t": "EEEAAAOOO",
    "h": [
      "meme",
      "funny",
      "viral",
      "music",
      "cool",
      "cat"
    ],
    "s": "Coub · Gud boi",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/9e8bb82e752/b4606f87bb0005a4903f6/muted_mp4_big_size_1578528700_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/7da986e0892/40e58e3b3b74b75610f5f/1578528737_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/27dlcy",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/260c023529d/6b793163ad64361ef12ca/1605703388_med_1578528724_med.mp3",
    "sa": "Coub (Gud boi)"
  },
  {
    "id": "vid_ext_2f57b20465b640",
    "t": "Snoop Pirate",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "3d",
      "3danimatedshortfilm",
      "3danimatedshorts"
    ],
    "s": "Coub · BroShow",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/668d045d9f5/f5d21824905e4a7bdd938/muted_mp4_big_size_1637439557_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/b6ac5156fc5/9bb27dd0e77987e353dba/big_1637439571_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2y5zjz",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/e1ef1923c14/28fb075f27ecdaed42bcd/1637439559_mp3-med.mp3",
    "sa": "Coub (BroShow)"
  },
  {
    "id": "vid_ext_e1d2a2612216c0",
    "t": "Seat Belts Everyone",
    "h": [
      "educational",
      "science",
      "explained",
      "bus",
      "children",
      "family"
    ],
    "s": "Coub · iSiege",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/d3090477765/0716a116e396c189f1f38/muted_mp4_big_size_1498519525_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/6f91f587f1d/1189df231831f5b49ccd0/1498519535_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/vee5s",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/211a8a61fa4/71211aa8c698c45212ce5/1605606280_med_1498519529_med.mp3",
    "sa": "Coub (iSiege)"
  },
  {
    "id": "vid_ext_4ce5bbfdae3f4f",
    "t": "Chicks",
    "h": [
      "trending",
      "clips",
      "explore",
      "grilledchicken",
      "koreanstreetfood",
      "roastchicken"
    ],
    "s": "Coub · Yow!",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/f7d11f87f98/59fe07eb35f7dbb187f81/muted_mp4_big_size_1679148640_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/574aaaee505/7a2f2e279b2b1ad3a4aa2/big_1679148649_00026.jpg",
    "d": 8,
    "u": "https://coub.com/view/3avvx9",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/278616e1874/c824a71484cd5c6698ef0/1679148644_mp3-med.mp3",
    "sa": "Coub (Yow!)"
  },
  {
    "id": "vid_ext_ba00f50482a6a4",
    "t": "comissar Floppa",
    "h": [
      "meme",
      "funny",
      "viral",
      "dawnofwar",
      "warhammer40000"
    ],
    "s": "Coub · Gothi₡ loli",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/c8c5fc7ec7f/eb9d102a3b5ca93b068eb/muted_mp4_big_size_1632842285_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/4f72313dc73/35c9dc4f06c737375c3e1/big_1632842292_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2wkqov",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/68947e66be4/73554bd8a922c187b03b4/1632842286_mp3-med.mp3",
    "sa": "Coub (Gothi₡ loli)"
  },
  {
    "id": "vid_ext_84b0f383b8ebe4",
    "t": "Engage Kiss",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "engagekiss",
      "anime",
      "barnscourtneykicks"
    ],
    "s": "Coub · Higgins",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/faf7c4fd3ab/dfb5c903ae99234a44f5f/muted_mp4_big_size_1655033544_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/a97a3119223/fa00cf770b5feb6a9c98e/big_1655033554_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/3351vx",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/2feccfd49da/ca0190898916680f2cefa/1655033547_mp3-med.mp3",
    "sa": "Coub (Higgins)"
  },
  {
    "id": "vid_ext_a5f7593bfd5fa9",
    "t": "Dancing flower",
    "h": [
      "educational",
      "science",
      "explained",
      "slowdance",
      "timewarp",
      "slowmo"
    ],
    "s": "Coub · Bogdan Kurdyukov",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/aa40f839576/665a4b23f0c66557807e2/muted_mp4_big_size_1541894827_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/9041fc43cbd/a01084b6cbf4503e66a24/1541894852_00062.jpg",
    "d": 20,
    "u": "https://coub.com/view/1hqmf2",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/2109ba87c60/f4790d4cc1c0bae1ee5a2/1605655566_med_1541894843_med.mp3",
    "sa": "Coub (Bogdan Kurdyukov)"
  },
  {
    "id": "vid_ext_4b786c69fb2eda",
    "t": "🕯2/2 inst-bambi___moon",
    "h": [
      "trending",
      "clips",
      "explore",
      "livecoub",
      "girl",
      "aesthetic"
    ],
    "s": "Coub · CaroLunaris",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/dab92aecf6c/a67cbda70832858cad6ba/muted_mp4_big_size_1601625136_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/50d8491c0ab/5914314d36b97aa63950e/1601625190_00029.jpg",
    "d": 9,
    "u": "https://coub.com/view/2jx97j",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/77e42b71771/11e4d5eca50cf342c6ec8/1601625183_mp3-med.mp3",
    "sa": "Coub (CaroLunaris)"
  },
  {
    "id": "vid_ext_14dc19a85cdede",
    "t": "Roker cat",
    "h": [
      "meme",
      "funny",
      "viral",
      "cat",
      "cats",
      "comp"
    ],
    "s": "Coub · Yudachi Esmintseva",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/24e8831e3ce/e5b5c07d7c102a740e441/muted_mp4_big_size_1568119839_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/ceed925d223/cf21c4e6c8eba54381c29/1497337868_00030.jpg",
    "d": 9,
    "u": "https://coub.com/view/uztmh",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/68416486981/57d37bf480b6e4f80e6df/1605603227_med_1497337858_med.mp3",
    "sa": "Coub (Yudachi Esmintseva)"
  },
  {
    "id": "vid_ext_8ae71f52f972b1",
    "t": "Classic GODZILLA Scene (Godzilla vs King Ghidorah)",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "fusrodah",
      "godzilla"
    ],
    "s": "Coub · Jakey Ausmus",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/2476ee134c0/c913ba2e80e6e22ce00d6/muted_mp4_big_size_1420772570_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/2476ee134c0/c913ba2e80e6e22ce00d6/1420772580_00022.jpg",
    "d": 7,
    "u": "https://coub.com/view/4ke2f",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/8be6a5991e3/28a1c9c15c37e114f306c/1605440801_med_1446057927_med.mp3",
    "sa": "Coub (Jakey Ausmus)"
  },
  {
    "id": "vid_ext_acd73a2d915a13",
    "t": "Old School Motorcycling",
    "h": [
      "educational",
      "science",
      "explained",
      "bsa",
      "dirt",
      "documentary"
    ],
    "s": "Coub · Johnny Depp",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/e16fa2f15e5/8710e5b67b4feee03bc84/muted_mp4_big_size_1567722984_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/41e3f6f971c/db822fdc96dda80dc0438/1405786827_00015.jpg",
    "d": 5,
    "u": "https://coub.com/view/2jje9",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/6fd0a94b838/db4de4fd63c470366d41f/1605432290_med_1446014163_med.mp3",
    "sa": "Coub (Johnny Depp)"
  },
  {
    "id": "vid_ext_8b6c2b1e370fdd",
    "t": "Dr. Darkness",
    "h": [
      "trending",
      "clips",
      "explore",
      "dr",
      "strange",
      "trippy"
    ],
    "s": "Coub · LickAllMyHoles",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/0e5c739ddad/ef7d61eae8444ce215f93/muted_mp4_big_size_1520856144_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/71a06f9eb9a/4586f0ca51ae1d1e85971/1520856205_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/14qlp8",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/5322961ad79/3e853be45fb0e46e27c51/1605638787_med_1520856190_med.mp3",
    "sa": "Coub (LickAllMyHoles)"
  },
  {
    "id": "vid_ext_699b303386ccc5",
    "t": "hackerman",
    "h": [
      "meme",
      "funny",
      "viral",
      "memes"
    ],
    "s": "Coub · SHEOHARATTᅠᅠᅠᅠᅠ",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/9be4da9f70d/9556989bd5674dad442c6/muted_mp4_big_size_1588580575_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/d2c59267130/ed1b50e8839bd29aaf6cf/1588580583_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2degvi",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/961faf95674/ec17c2c53fe7c4d0657c8/1605692321_med_1588580575_med.mp3",
    "sa": "Coub (SHEOHARATTᅠᅠᅠᅠᅠ)"
  },
  {
    "id": "vid_ext_59e08a002bf51f",
    "t": "Can you change me?",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "mad",
      "amv",
      "asmv"
    ],
    "s": "Coub · yato",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/0b4c23f3932/48b936387306917c33f0e/muted_mp4_big_size_1604143973_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/a55d60ae0e4/0095a3efb6476c6fb9e31/1604144030_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2l2q6t",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/dc0f2e75412/7c76e63ee43a3ead6440c/1604144020_mp3-med.mp3",
    "sa": "Coub (yato)"
  },
  {
    "id": "vid_ext_d38206273dc788",
    "t": "no more than sadness",
    "h": [
      "educational",
      "science",
      "explained",
      "sadness",
      "trees",
      "spring"
    ],
    "s": "Coub · DJERJET",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/0a53495ee54/b88c035945f6da3f5e72a/muted_mp4_big_size_1523796526_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/0f808736992/dc511f8d19a34e1d068b7/1523796558_00015.jpg",
    "d": 5,
    "u": "https://coub.com/view/16gjb9",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/0079fb14532/0053baafc6d68542afc4c/1605646815_med_1523796544_med.mp3",
    "sa": "Coub (DJERJET)"
  },
  {
    "id": "vid_ext_d55fde6f551918",
    "t": "💮ｉｔ’ｓ ｏｋ • i like u 💮",
    "h": [
      "trending",
      "clips",
      "explore",
      "aesthetic",
      "aestheticanime",
      "aestheticjapan"
    ],
    "s": "Coub · barusu",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/cf46f97315d/6878a49f5df6532a6a5cb/muted_mp4_big_size_1568080505_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/7e74e1d028e/9d9189729eb1369b2f442/1483334600_00007.jpg",
    "d": 2,
    "u": "https://coub.com/view/lvs97",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/c816aa40969/10cbe2e14f3baaef46625/1605569637_med_1483334597_med.mp3",
    "sa": "Coub (barusu)"
  },
  {
    "id": "vid_ext_59826b439000cc",
    "t": "loli tok",
    "h": [
      "meme",
      "funny",
      "viral",
      "anime",
      "cute",
      "dance"
    ],
    "s": "Coub · AndreS l AniMemeS 「NcR」",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/6df0cbb775e/236cf4dd3e1366d06ab82/muted_mp4_big_size_1568087561_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/80cc915b115/4dbb0371ce192c4d1f0a2/1486315959_00030.jpg",
    "d": 9,
    "u": "https://coub.com/view/roqrj",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/ae6c7b9c2bf/b51bd6352297d1b171a7d/1605580102_med_1486315951_med.mp3",
    "sa": "Coub (AndreS l AniMemeS 「NcR」)"
  },
  {
    "id": "vid_ext_f03ee2b0b5b887",
    "t": "Knife blade",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "scandroidonyx",
      "scandroid",
      "onyx"
    ],
    "s": "Coub · Without memories",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/f4a17a4df39/2a4029ea92dd28991c865/muted_mp4_big_size_1578230329_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/01464613120/2dfd4842a8df56faaa4a2/1578230388_00011.jpg",
    "d": 3,
    "u": "https://coub.com/view/27753n",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/2c59b1202d3/56a928c7cef2fde050bbd/1605702943_med_1578230364_med.mp3",
    "sa": "Coub (Without memories)"
  },
  {
    "id": "vid_ext_974958387d27fc",
    "t": "World on Fire",
    "h": [
      "educational",
      "science",
      "explained",
      "inkspots",
      "worldonfire",
      "fire"
    ],
    "s": "Coub · Charlie Sheen",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/557f07e8532/e91f46c885d62b1ab02d7/muted_mp4_big_size_1758097850_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/616059926e4/b9f6134f0e6314875047b/big_1758097857_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/49ucrl",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/cf6c0895599/ad69459221b1a2dfb27a3/1758097852_mp3-med.mp3",
    "sa": "Coub (Charlie Sheen)"
  },
  {
    "id": "vid_ext_5511e3f51478fa",
    "t": "Just relax//",
    "h": [
      "trending",
      "clips",
      "explore",
      "relax",
      "chill",
      "neon"
    ],
    "s": "Coub · Lightstorm",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/9664c19cef6/d95eaa5c5dbe672598f1e/muted_mp4_big_size_1582471079_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/cf83d00d15f/e0e0d4298544699e98ae3/1582471137_00005.jpg",
    "d": 1,
    "u": "https://coub.com/view/29ow9y",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/cce86d30170/cc28868e5463851ef6153/1605708519_med_1582471124_med.mp3",
    "sa": "Coub (Lightstorm)"
  },
  {
    "id": "vid_ext_a33f1a2c487c34",
    "t": "The office maniac",
    "h": [
      "meme",
      "funny",
      "viral",
      "theoffice"
    ],
    "s": "Coub · Fooley CT",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/fdcc8714967/10ec48e68452cf33522ac/muted_mp4_big_size_1567831020_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/577c4f9c898/9a22b3c98095f696b9149/1450192789_00008.jpg",
    "d": 3,
    "u": "https://coub.com/view/9r5ax",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/7db9be05759/94508ec42c7c3c4b18e00/1605467302_med_1450192762_med.mp3",
    "sa": "Coub (Fooley CT)"
  },
  {
    "id": "vid_ext_632c1dd7d96c56",
    "t": "A warrior religion with fanatical legions, drunk on spice waving the green-black banner",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "dune",
      "sardaukar",
      "fremen"
    ],
    "s": "Coub · micekzon",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/4bfeda6d866/11dc83c24a15019f69dc6/muted_mp4_big_size_1644076830_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/a3964250bd1/f547ec8d3f92ab11e8108/big_1644076894_00024.jpg",
    "d": 8,
    "u": "https://coub.com/view/309v12",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/61dfa9b483d/721279aec43b6b0114c90/1644076883_mp3-med.mp3",
    "sa": "Coub (micekzon)"
  },
  {
    "id": "vid_ext_1ce7c0b28785a1",
    "t": "Lightning ☮",
    "h": [
      "educational",
      "science",
      "explained",
      "lightning",
      "film",
      "anime"
    ],
    "s": "Coub · 𝓜𝓪𝓼𝓪𝓶𝓾𝓷𝓮 ☮",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/3033fafc796/52dbc0cf7c6853e5f862f/muted_mp4_big_size_1567878875_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/35b29a65d83/86cfed9b05675cda3e0ef/1471435752_00006.jpg",
    "d": 2,
    "u": "https://coub.com/view/c7dq7",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/f404ddaa3d5/0fc82e28f2b57ea3e7f40/1605485316_med_1471435800_med.mp3",
    "sa": "Coub (𝓜𝓪𝓼𝓪𝓶𝓾𝓷𝓮 ☮)"
  },
  {
    "id": "vid_ext_b16935d9484854",
    "t": "Crazy view of NYC! 😳😲",
    "h": [
      "trending",
      "clips",
      "explore",
      "newyork",
      "nyc",
      "new"
    ],
    "s": "Coub · sanches812",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/d347ba2f9d7/4802318f21a0b5a3b3f6b/muted_mp4_big_size_1642201203_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/615ea524cc5/dbfe097f04328bc5eeeb9/big_1642201209_00024.jpg",
    "d": 7,
    "u": "https://coub.com/view/2zpewa",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/20f183dbfea/27fad228fba031f18006b/1642201204_mp3-med.mp3",
    "sa": "Coub (sanches812)"
  },
  {
    "id": "vid_ext_80e37925f1966f",
    "t": "Catopter",
    "h": [
      "meme",
      "funny",
      "viral",
      "cat",
      "helicopter",
      "war"
    ],
    "s": "Coub · UltWolf",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/d498d2cdcd8/7a3ecc5131f95475724d2/muted_mp4_big_size_1570960137_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/e7873082223/a4ab2979f103b971423d6/1563476404_00022.jpg",
    "d": 7,
    "u": "https://coub.com/view/1y29s6",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/381826f508c/58962c0fd9944440379e5/1605646800_med_1563476392_med.mp3",
    "sa": "Coub (UltWolf)"
  },
  {
    "id": "vid_ext_5812e5ca16dc95",
    "t": "Gabe the Dog - 5 EPIC TV series Soundtrack",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "5epic",
      "5epicsoundtracks",
      "5epictvshow"
    ],
    "s": "Coub · Doggo_page",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/34dc16f11ef/a2bf70a600efc1dcacbbd/muted_mp4_big_size_1473982451_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/76ad2eed822/711d9c004988a7a6b3c9d/1473982461_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/evept",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/f64bbe87646/0999346f0ff2fb1ce1eab/1605523131_med_1473982451_med.mp3",
    "sa": "Coub (Doggo_page)"
  },
  {
    "id": "vid_ext_59cba4b6ea7271",
    "t": "Saruman casting Weather Spell",
    "h": [
      "educational",
      "science",
      "explained",
      "sarumancastingweatherspe",
      "weather",
      "spell"
    ],
    "s": "Coub · PI",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/d17d10c5371/1e5060a80aca5727e52d1/muted_mp4_big_size_1609249233_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/49ff8f74e77/ddb6f172798eff2ef4bf8/big_1609249245_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/2ncgk5",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/88f3000d270/7b706becc1401775c6c41/1609249238_mp3-med.mp3",
    "sa": "Coub (PI)"
  },
  {
    "id": "vid_ext_37f12bf7312a2f",
    "t": "Tokyo relax",
    "h": [
      "trending",
      "clips",
      "explore",
      "japan",
      "tokyo",
      "firevfire"
    ],
    "s": "Coub · Anime_╰(▔∀▔)╯_eminA",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/aa1a6a8d556/e5836972a64f91192253a/muted_mp4_big_size_1583947303_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/3a3b3bd9e43/19539c2315716bdb5e8e1/1583947323_00027.jpg",
    "d": 8,
    "u": "https://coub.com/view/2aitin",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/c100c9e8f54/e890d8f73d367528820d5/1605705205_med_1583947314_med.mp3",
    "sa": "Coub (Anime_╰(▔∀▔)╯_eminA)"
  },
  {
    "id": "vid_ext_a52eced7d4903b",
    "t": "Doggo B.Day | re: coub.com/view/gbto3",
    "h": [
      "meme",
      "funny",
      "viral",
      "atomic",
      "caution",
      "coub"
    ],
    "s": "Coub · Light Tuesday",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/358585d118d/86536e0c0e1fd62bfc130/muted_mp4_big_size_1567962756_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/602834334ae/4d46ac7cf4f8a53f9b5e8/1478716293_00028.jpg",
    "d": 9,
    "u": "https://coub.com/view/gfwhr",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/64bd17171f1/6ca693b0989a4715d3074/1605542719_med_1478716283_med.mp3",
    "sa": "Coub (Light Tuesday)"
  },
  {
    "id": "vid_ext_2106261346bf58",
    "t": "AWAKEN MAH TRANSLATE",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "jojo",
      "awaken",
      "translate"
    ],
    "s": "Coub · GelaSempai",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/501df7c700e/d2ff66a3f744d71b3aaae/muted_mp4_big_size_1580750093_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/1710b3e54ca/6b79b7f3e0a673564c9aa/1580750098_00021.jpg",
    "d": 7,
    "u": "https://coub.com/view/28ozy1",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/a9ab0ba9124/f6095616ee566ea7b22e3/1605706328_med_1580750093_med.mp3",
    "sa": "Coub (GelaSempai)"
  },
  {
    "id": "vid_ext_13953cbbdeb046",
    "t": "Rainy weather",
    "h": [
      "educational",
      "science",
      "explained",
      "rainyweather",
      "theanimals",
      "nature"
    ],
    "s": "Coub · Volchish",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/897f99bbbcf/6832b7732bde9c368b253/muted_mp4_big_size_1570035328_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/375e20f0395/289378210e8b832255d4d/1555603826_00015.jpg",
    "d": 5,
    "u": "https://coub.com/view/1smar2",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/fb66d1c9aeb/1ca138b39825a1a470834/1605679029_med_1555603819_med.mp3",
    "sa": "Coub (Volchish)"
  },
  {
    "id": "vid_ext_329e36ae7f6637",
    "t": "P E A C E",
    "h": [
      "trending",
      "clips",
      "explore",
      "peace",
      "mountains",
      "sunset"
    ],
    "s": "Coub · Mk. Razer",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/d23ff3f8975/78ba4517a5bca18300376/muted_mp4_big_size_1574724539_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/53b8342c794/a1637d75f4d2deac4d79c/1574724587_00063.jpg",
    "d": 20,
    "u": "https://coub.com/view/252yqi",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/dabee616340/99abe069905eb86f67604/1605698600_med_1574724574_med.mp3",
    "sa": "Coub (Mk. Razer)"
  },
  {
    "id": "vid_ext_12de767d834634",
    "t": "Dank Meme Vine Compilation #6 [OFFENSIVE]",
    "h": [
      "meme",
      "funny",
      "viral",
      "memefarmer",
      "dank",
      "dankest"
    ],
    "s": "Coub · Conner Walters",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/8a0f03b1b47/5f1c5d68c457337da9fa0/muted_mp4_big_size_1470911656_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/73862a8357d/759edd2d59f4fcf92a0e1/1474011766_00016.jpg",
    "d": 5,
    "u": "https://coub.com/view/dnlee",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/8b9970a566f/6ff5b7786d5144adafcaa/1605506996_med_1470911678_med.mp3",
    "sa": "Coub (Conner Walters)"
  },
  {
    "id": "vid_ext_67a232374c0f87",
    "t": "What is JoJo's Bizarre Adventure",
    "h": [
      "animeedit",
      "movieedit",
      "edit",
      "jojo",
      "anime",
      "fun"
    ],
    "s": "Coub · Anton Shumak",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/f78517fda99/7129748d2cbee3b10a34c/muted_mp4_big_size_1570650526_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/a2d9324321d/918b939556489173d7adf/1545068681_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/1k0arv",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/b0c33c59321/e946c15fc38d29d85e590/1605661897_med_1545068668_med.mp3",
    "sa": "Coub (Anton Shumak)"
  },
  {
    "id": "vid_ext_ee676d21dac9f1",
    "t": "Volcano KILAUEA Eruption",
    "h": [
      "educational",
      "science",
      "explained",
      "volcano",
      "kilauea",
      "eruption"
    ],
    "s": "Coub · Taras Kireev",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/f1be4893930/1cf42df0571a421bd8359/muted_mp4_big_size_1584881947_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/863dc31f708/968c06d1488ce3901c25e/1527021163_00032.jpg",
    "d": 10,
    "u": "https://coub.com/view/18bxaq",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/409d4dd5c1e/4045c542e9f62d85fdcf0/1605625756_med_1527021148_med.mp3",
    "sa": "Coub (Taras Kireev)"
  },
  {
    "id": "vid_ext_46e94b6c6c3f79",
    "t": "Quad_Squad",
    "h": [
      "trending",
      "clips",
      "explore",
      "broadening",
      "fly",
      "flying"
    ],
    "s": "Coub · MihailKo",
    "v": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_file/accbb8bfa1a/29abd8ed683fd674a08c4/muted_mp4_big_size_1495142401_muted_big.mp4",
    "p": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_image/10ec31c00e5/ab330281a815fd52e02d3/1495142443_00024.jpg",
    "d": 8,
    "u": "https://coub.com/view/uarb6",
    "pl": "Coub",
    "a": "https://attachments-cdn-s.coub.com/coub_storage/coub/simple/cw_looped_audio_med/37e2ad9518f/a1d275cca6ffbb33e3056/1605598264_med_1495142416_med.mp3",
    "sa": "Coub (MihailKo)"
  }
];

export function buildSeedExternalVideoRecords(
  account: { id: string; username: string; displayName: string; avatarUrl: string },
  timestampIso = '2026-01-01T00:00:00.000Z',
): VideoRecord[] {
  return SEED_EXTERNAL_VIDEOS.map((entry, idx) => {
    const duration = entry.d > 0 ? entry.d : 10;
    const createdMs = Date.parse(timestampIso) - idx * 60_000;
    return {
      id: entry.id,
      creatorId: account.id,
      creatorUsername: account.username,
      creatorDisplayName: account.displayName,
      creatorAvatarUrl: account.avatarUrl,
      title: entry.t,
      caption: '',
      hashtags: entry.h,
      soundTitle: entry.s,
      soundPermittedReuse: false,
      videoUrl: entry.v,
      posterUrl: entry.p,
      mimeType: entry.v.endsWith('.webm') ? 'video/webm' : 'video/mp4',
      fileSizeBytes: 0,
      durationSec: duration,
      trimStartSec: 0,
      trimEndSec: duration,
      textOverlay: '',
      visibility: 'public',
      processingStatus: 'ready',
      rightsBasis: 'authorised_embed',
      sourceAttribution: entry.sa,
      externalSourceUrl: entry.u,
      externalPlatform: entry.pl,
      externalEmbedUrl: null,
      externalAudioUrl: entry.a || null,
      playbackMode: 'native_video',
      allowComments: 'everyone',
      allowDownloads: false,
      watermarkIncludeCreator: false,
      isFeatured: false,
      isArchived: false,
      archivedAt: null,
      likesCount: 0,
      commentsCount: 0,
      repostsCount: 0,
      savesCount: 0,
      downloadsCount: 0,
      viewsCount: 0,
      createdAt: Number.isFinite(createdMs) ? new Date(createdMs).toISOString() : timestampIso,
    };
  });
}

export function ensureSeedExternalVideos(
  db: { videos: VideoRecord[] },
  account: { id: string; username: string; displayName: string; avatarUrl: string },
  minExternalVideos = 1,
): number {
  const existingExternalCount = db.videos.reduce(
    (sum, v) => sum + (v.creatorId === account.id ? 1 : 0),
    0,
  );
  if (existingExternalCount >= minExternalVideos) return 0;

  const seenIds = new Set(db.videos.map((v) => v.id));
  const seenUrls = new Set(
    db.videos.map((v) => v.externalSourceUrl).filter((u): u is string => Boolean(u)),
  );
  const candidates = buildSeedExternalVideoRecords(account);
  let added = 0;
  for (const video of candidates) {
    if (seenIds.has(video.id)) continue;
    if (video.externalSourceUrl && seenUrls.has(video.externalSourceUrl)) continue;
    seenIds.add(video.id);
    if (video.externalSourceUrl) seenUrls.add(video.externalSourceUrl);
    db.videos.push(video);
    added += 1;
  }
  return added;
}
