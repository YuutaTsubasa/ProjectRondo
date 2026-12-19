import type {StageId} from '../domain/stage/stageIds';
export interface ActivityHost {readonly stageId:StageId;readonly name:string;readonly role:string;readonly greeting:string;readonly uniform:'blue'|'teal'}
/** Existing stages only: hosts are welcome desks, never quest gates. The uniform picks the model: blue is the man, teal the woman. */
export const ACTIVITY_HOSTS:readonly ActivityHost[]=[
 {stageId:'course',name:'嵐恩',role:'天廊領航員',greeting:'想從高處看看王城嗎？我替你開啟白宮天廊。',uniform:'blue'},
 {stageId:'palace',name:'汐亞',role:'引水道巡守',greeting:'水道的巡檢路線開放了，隨時可以出發。',uniform:'teal'},
 {stageId:'course-2',name:'洛德',role:'白柱巡檢員',greeting:'石柱間有一條輕巧的路，來試試身手吧。',uniform:'blue'},
 {stageId:'course-3',name:'晨伊',role:'階庭接待員',greeting:'沿著晨光往上走，露臺就在前方。',uniform:'teal'},
 {stageId:'course-4',name:'璐卡',role:'星廊領航員',greeting:'準備好連續盾衝了嗎？水晶會替你引路。',uniform:'teal'},
 {stageId:'course-5',name:'凱恩',role:'王宮試煉官',greeting:'歡迎來到王宮。王冠巡禮會用上你的全部本領，要出發嗎？',uniform:'blue'},
 {stageId:'palace-1-2',name:'米菈',role:'中庭管理員',greeting:'中庭的懸浮核心已啟動，歡迎來走一趟。',uniform:'teal'},
 {stageId:'palace-1-3',name:'艾洛',role:'露臺巡守',greeting:'天空露臺風景很好，我可以帶你到入口。',uniform:'blue'},
 {stageId:'palace-1-4',name:'柏恩',role:'拱橋守望員',greeting:'長拱橋已開放，過橋時留意腳下。',uniform:'blue'},
 {stageId:'course-2-1',name:'莫爾',role:'草原驛站員',greeting:'出了南門就是草原，先在丘道上跑跑看吧。',uniform:'blue'},
 {stageId:'course-2-2',name:'希兒',role:'石環守望員',greeting:'石環裡有幾根石柱會動，看準了再換線。',uniform:'teal'},
 {stageId:'course-2-3',name:'葛倫',role:'山脊嚮導',greeting:'彈簧會把你送上山脊，下坡時就盡情衝吧。',uniform:'blue'},
 {stageId:'course-2-4',name:'沐霏',role:'海岸巡守',greeting:'沿著海灣的星橋很漂亮，別只顧著看海喔。',uniform:'teal'},
 {stageId:'course-2-5',name:'賽門',role:'燈塔守望員',greeting:'這是草原最長的一條路，終點的燈塔等你。',uniform:'blue'},
 {stageId:'palace-2-1',name:'芮娜',role:'聖林守門人',greeting:'林道的石階長滿荊棘，小心腳下。',uniform:'teal'},
 {stageId:'palace-2-2',name:'歐文',role:'藤蔓渡台管理員',greeting:'渡台會來回移動，等它靠過來再跳。',uniform:'blue'},
 {stageId:'palace-2-3',name:'琪雅',role:'林間巡守',greeting:'這條路要一口氣跑完，荊棘和守衛都不少。',uniform:'teal'},
 {stageId:'palace-2-4',name:'布蘭',role:'樹冠升降員',greeting:'升降台會帶你到樹冠上，抓好時機。',uniform:'blue'},
 {stageId:'palace-2-5',name:'伊菲',role:'聖林試煉官',greeting:'聖林試煉會用上你學過的全部，準備好了嗎？',uniform:'teal'},
 {stageId:'town-1',name:'港務官',role:'南碼頭接待員',greeting:'看著海面發呆，白城的幻影就會浮上來。要不要跑進去，一路登上幻境裡的主塔？',uniform:'blue'},
 {stageId:'palace-1-5',name:'芙蘭',role:'花園側迴廊接待員',greeting:'在北側露臺歇歇腳吧。花園側迴廊通往雲端，想挑戰這條長路嗎？',uniform:'teal'},
];
export const getActivityHost=(stageId:string):ActivityHost|undefined=>ACTIVITY_HOSTS.find(host=>host.stageId===stageId);
