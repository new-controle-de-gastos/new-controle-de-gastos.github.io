// =====================================================================
//  v35: ENTENDER UMA ETIQUETA DE PRATELEIRA (Comparar mercados)
//  Recebe as linhas que o leitor achou na imagem (ou um texto digitado ou falado) e diz: o produto sem a marca, o tamanho e o preço.
//  "ARROZ SOLITO T1 5KG / R$ 24,99" → Arroz, 5 kg, 24,99 e, embaixo, "Solito T1". A marca não conta; o tamanho conta.
//  Aqui só há regras (nada de tela nem de internet): o mesmo texto dá sempre a mesma resposta, e o teste roda fora do app.
// =====================================================================
'use strict';
const Etiqueta = (() => {
  const sem = (s) => String(s === null || s === undefined ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  // -------------------------------------------------------------------
  //  OS PRODUTOS: nome | como aparece nas etiquetas (; separa os jeitos) | tipos que são outro produto
  //  "^" no começo: só vale como a primeira palavra. "*": a marca conta (Coca-Cola não é Dolly). "+": o que se compra por unidade.
  //  Nos tipos, o que está entre parênteses é o comum: a etiqueta que não diz nada é desse (feijão sem nada é carioca).
  // -------------------------------------------------------------------
  const LISTA = `
Arroz|arroz|(branco):agulhinha agulh,integral:integ int,parboilizado:parb parbo parboil,arbóreo:arborio,japonês:japones oriental,negro
Feijão|feijao;feij|(carioca):cariq car,preto:pto pret,branco:bco,fradinho,vermelho,rajado,jalo,verde,azuki,roxinho,de corda:corda
Farinha de trigo|farinha trigo;far trigo;farinha=Farinha;^far=Farinha|integral:integ int
Farinha de mandioca|farinha mandioca;far mandioca;farinha mand;far mand;farinha biju|
Farinha de milho|farinha milho;far milho;flocao;milharina|
Farinha de rosca|farinha rosca;far rosca|
Farinha de aveia|farinha aveia;far aveia|
Farinha láctea|farinha lactea;far lactea|
Fubá|fuba|
Açúcar|acucar;acuc;^acu|refinado:refin ref,cristal:crist cris,mascavo:masc,demerara:dem,de confeiteiro:confeiteiro confeit,orgânico:organico
Óleo de soja|oleo soja;^ol soja;oleo|
Óleo de milho|oleo milho;^ol milho|
Óleo de girassol|oleo girassol;oleo giras;^ol giras|
Óleo de canola|oleo canola;^ol canola|
Óleo de coco|oleo coco|
Óleo composto|oleo composto|
Azeite|azeite|
Vinagre|vinagre;^vinag|de maçã:maca,de vinho:vinho,de álcool:alcool,balsâmico:balsamico
Sal|^sal|(refinado):refin ref,grosso:gros,light,rosa:himalaia
Café|cafe|(torrado):torr trad tradicional,solúvel:soluvel sol instantaneo inst,em cápsula:capsula capsulas caps,em grãos:graos grao,descafeinado:descaf
Cappuccino|cappuccino;capuccino;capuccin|
Leite condensado|leite condensado;leite cond;^lt cond;^lte cond|
Leite em pó|leite po;^lt po;^lte po;composto lacteo;leite em po;leite ninho|(integral):integ,desnatado:desn
Leite de coco|leite coco|
Leite fermentado|leite fermentado;leite ferm|
Leite|leite;^lte;^lt|(integral):integ int,semidesnatado:semi semidesn,desnatado:desn desnat,zero lactose:lactose zerolac
Creme de leite|creme leite;^cr leite;^crm leite|
Doce de leite|doce leite|
Achocolatado|achocolatado;achoc;^ach po;^ach;nescau;toddy|
Macarrão instantâneo|macarrao instantaneo;macarrao inst;^mac inst;^massa inst;miojo;lamen|
Macarrão|macarrao;^mac;^massa;espaguete;espag;talharim;fettuccine;fettuccini|integral:integ int
Massa de pastel|massa pastel|
Massa de lasanha|massa lasanha|
Massa de pizza|massa pizza|
Molho de tomate|molho tomate;molho tom;^mol tomate;^mol tom;molho pronto;molho|
Molho barbecue|molho barbecue;barbecue;molho bbq|
Molho inglês|molho ingles|
Molho branco|molho branco|
Molho madeira|molho madeira|
Molho para salada|molho salada|
Molho de pimenta|molho pimenta|
Molho de soja|molho soja;shoyu;molho shoyu|
Molho de alho|molho alho|
Extrato de tomate|extrato tomate;extrato tom;^ext tomate;^ext tom;^extr tomate;extrato;massa tomate;elefante|
Polpa de tomate|polpa tomate;passata|
Tomate pelado|tomate pelado|
Milho verde|milho verde;milho conserva;milho lata;milho|
Milho de pipoca|milho pipoca|
Pipoca de micro-ondas|pipoca micro;pipoca microondas;pipoca|
Ervilha|ervilha;erv|
Seleta de legumes|seleta|
Azeitona|azeitona;^azeit verde;^azeit vde;^azeit preta|verde:vde vd,preta:pta
Palmito|palmito|
Cogumelo|cogumelo;champignon|
Atum|atum|
Sardinha|sardinha;sard|
Maionese|maionese;maion|
Ketchup|ketchup;catchup;catch|
Mostarda|mostarda;^most|
Amido de milho|amido milho;amido;maizena|
Fermento|fermento;^ferm|biológico:biologico biol,(em pó):po quim quimico
Aveia|aveia|
Granola|granola|
Cereal matinal|cereal matinal;cereal;^cer mat;sucrilhos;sucrilho|*
Gelatina|gelatina;^gelat;^gel po|
Pudim|pudim|
Goiabada|goiabada|
Geleia|geleia|
Mel|^mel;mel abelha|
Biscoito|biscoito;^bisc;bolacha;^bol;rosquinha;^rosq;cream cracker;wafer;^waf;club social|recheado:rech rechead,água e sal:sal cracker cream salgado salg,maisena:maizena maiz,maria,wafer:waf,rosquinha:rosq,de polvilho:polvilho,cookie:cookies
Mistura para bolo|mistura bolo;^mist bolo;^mist p bolo|
Bolo|bolo|
Pão de queijo|pao queijo|
Pão de mel|pao mel|
Pão de forma|pao forma;pao fatiado;pao sanduiche|integral:integ int
Pão de hambúrguer|pao hamburguer;pao hamb|
Pão de hot dog|pao hot;pao cachorro|
Pão francês|pao frances;pao sal|
Pão|pao|caseiro:cas,italiano,sírio:sirio,australiano,doce,de alho:alho,de batata:batata,de milho:milho,integral:integ int
Bisnaguinha|bisnaguinha;bisnaga;bisnaguito|
Torrada|torrada|
Panetone|panetone;^panet;chocotone;chocottone|
Batata palha|batata palha;^bat palha|
Batata congelada|batata congelada;batata pre;batata palito;^bat cong;batata mccain;^bat pre|
Salgadinho|salgadinho;^salg;doritos;ruffles;cheetos;fandangos;pringles;baconzitos;batata ruffles;batata lays;batata pringles;batata chips|*
Amendoim|amendoim;amend|
Paçoca|pacoca|
Castanha|castanha|*
Barra de cereal|barra cereal;barrinha cereal|
Chocolate|chocolate;choc|*
Bombom|bombom;bonbon;bombons;^bomb|*
Bala|^bala;^balas|*
Chiclete|chiclete;chicle;goma mascar;trident|*
Refrigerante|refrigerante;refrig;refri;^ref|*zero:diet light
Coca-Cola|coca cola;coca|zero:diet light
Guaraná Antarctica|guarana antarctica;guarana antartica;guarana ant|zero:diet light
Guaraná|guarana|*zero:diet light
Fanta|fanta|zero:diet light
Sprite|sprite|zero:diet light
Pepsi|pepsi|zero:diet light
Suco em pó|suco po;refresco;^refr po;tang;clight|
Suco|suco;nectar;^sco;^suc;del valle|integral:integ int
Bebida de soja|bebida soja;ades|
Água de coco|agua coco|
Água sanitária|agua sanitaria;agua sanit;qboa;candida|
Água mineral|agua mineral;agua min;agua|com gás:gas
Cerveja|cerveja;^cerv;^cerva|*
Vinho|vinho;^vin|*
Energético|energetico;^energ|*
Isotônico|isotonico;gatorade;powerade|
Whisky|whisky;whiskey|*
Vodka|vodka|*
Cachaça|cachaca|*
Chá|^cha;^mate|mate,camomila:camom,hortelã:hortela,erva-doce:doce,cidreira,preto,verde,boldo,de hibisco:hibisco
Erva-mate|erva mate;^erva|
Farofa|farofa|
Polvilho|polvilho|azedo,doce
Tapioca|tapioca;goma tapioca|
Lentilha|lentilha|
Grão-de-bico|grao bico;grao de bico|
Canjica|canjica|
Proteína de soja|proteina soja;prot soja;soja texturizada|
Coco ralado|coco ralado;coco ral|
Tempero|tempero;^temp;sazon|completo:compl comp
Orégano|oregano|
Colorau|colorau;colorifico|
Pimenta-do-reino|pimenta reino;pim reino|
Canela|^canela|
Cominho|cominho|
Açafrão|acafrao;curcuma|
Páprica|paprica|
Louro|^louro;folha louro;folhas louro|
Adoçante|adocante|
Sopa|^sopa;sopao|
Caldo|caldo;^cald|
Ovos|ovos;ovo|(branco):bco brancos br,vermelhos:verm vermelho,caipira:caip,de codorna:codorna|un
Margarina|margarina;marg|
Manteiga|manteiga;^mant|
Requeijão|requeijao;requeij;^req|
Queijo ralado|queijo ralado;queijo ral;^qjo ral;parmesao ralado;parmesao ral;queijo parmesao ralado;queijo parmesao ral;^qjo parmesao ralado;^qjo parmesao ral|
Queijo mussarela|queijo mussarela;queijo muss;queijo mucarela;queijo mozarela;^qjo muss;mussarela;mucarela;muzzarela;^muss|
Queijo prato|queijo prato;^qjo prato|
Queijo minas|queijo minas;^qjo minas|
Queijo parmesão|queijo parmesao;^qjo parm;parmesao|
Queijo provolone|queijo provolone;provolone|
Cream cheese|cream cheese|
Queijo coalho|queijo coalho;^qjo coalho|
Queijo gorgonzola|gorgonzola|
Ricota|ricota|
Nata|^nata|
Chantilly|chantilly;chantily|
Queijo|queijo;^qjo|
Presunto|presunto;^pres|
Apresuntado|apresuntado;^apres|
Mortadela|mortadela;^mort|
Salame|salame|
Peito de peru|peito peru|
Bacon|bacon|
Iogurte|iogurte;^iog;danone;danoninho;activia|grego,natural:nat
Bebida láctea|bebida lactea;^beb lactea;^beb lac|
Linguiça|linguica;^ling|toscana:tosc,calabresa:calab,de frango:frango fgo,de pernil:pernil,cuiabana
Salsicha|salsicha;^sals|
Hambúrguer|hamburguer;^hamb|
Empanado de frango|nuggets;empanado;^emp frango;steak frango|
Lasanha|lasanha|
Pizza|pizza|
Sorvete|sorvete;^sorv|
Açaí|acai|
Carne moída|carne moida;patinho moido;acem moido;musculo moido;^moida;^moido|de patinho:patinho,de acém:acem,de músculo:musculo
Patinho|patinho|
Acém|acem|
Miolo de alcatra|miolo alcatra|
Alcatra|alcatra|
Contrafilé|contra file;contrafile;contra filet|
Picanha|picanha|(bovina):bov bovino,suína:suino suina
Filé de costela|file costela|
Costela|costela|(bovina):bov bovino,suína:suino suina
Músculo|musculo|
Coxão mole|coxao mole;cox mole;cha dentro|
Coxão duro|coxao duro;cox duro;cha fora|
Fraldinha|fraldinha|
Maminha|maminha|
Cupim|cupim|
Filé-mignon|file mignon;filet mignon|(bovino):bov bovina,suíno:suino suina
Paleta|paleta|
Lagarto|lagarto|
Capa de filé|capa file|
Ponta de peito|ponta peito|
Peito bovino|peito bov;peito bovino|
Fígado|figado|
Dobradinha|dobradinha;bucho|
Rabada|rabada;rabo bov;rabo boi|
Mocotó|mocoto|
Ossobuco|ossobuco;osso buco|
Carne seca|carne seca;charque;jerked|
Ancho|ancho;bife ancho;file ancho|
Chorizo|chorizo;bife chorizo|
Prime rib|prime rib|
T-bone|t bone;tbone|
Short rib|short rib|
Assado de tiras|assado tiras|
Peixinho|peixinho|
Matambre|matambre|
Língua|^lingua|
Coração bovino|coracao bovino;coracao bov|
Bife|^bife;^bifes|
Espetinho|espetinho;^espeto|
Kafta|kafta;cafta|
Medalhão|medalhao|
Cordeiro|^cordeiro|
Carne de sol|carne sol|
Filé de peito de frango|file peito frango;file peito fgo;file peito;file frango;file fgo;file peit;frango file peito;fgo file peito|
Peito de frango|peito frango;peito fgo;frango peito;fgo peito|
Coxa e sobrecoxa|coxa sobrecoxa;coxa sobrec;sobrecoxa;coxa;frango coxa;frango sobrecoxa;fgo coxa;fgo sobrecoxa|
Asa de frango|asa frango;asa fgo;asa;frango asa;fgo asa|
Coxinha da asa|coxinha asa;coxinha asa frango;coxinha asa fgo|
Coração de frango|coracao frango;coracao fgo;frango coracao;fgo coracao;coracao|
Moela|moela;moela frango;frango moela|
Frango a passarinho|frango passarinho;fgo passarinho|
Frango inteiro|frango inteiro;frango;^fgo|
Pernil|pernil|
Bisteca|bisteca|
Copa lombo|copa lombo|
Lombo|lombo|
Costelinha|costelinha|
Panceta|panceta|
Suã|^sua|
Toucinho|toucinho;toicinho|
Torresmo|torresmo|
Pé de porco|pe porco;pe suino|
Orelha de porco|orelha porco;orelha suina;orelha suino|
Joelho de porco|joelho porco;joelho suino|
Sassami|sassami;file sassami;filezinho frango;filezinho|
Meio da asa|meio asa|
Pé de frango|pe frango|
Galinha|^galinha|
Pescoço|^pescoco|
Dorso|^dorso|
Tilápia|tilapia;file tilapia|
Merluza|merluza;file merluza|
Salmão|salmao;file salmao|
Camarão|camarao|
Bacalhau|bacalhau|
Banana|^banana|nanica:caturra,prata,maçã:maca,da terra:terra
Maçã|^maca|gala,fuji,verde
Laranja|^laranja|(pera),lima,bahia
Limão|^limao|(taiti):tahiti,siciliano
Mamão|^mamao|(papaya):papaia,formosa
Manga|^manga|
Melancia|^melancia|
Melão|^melao|
Uva|^uva|
Abacaxi|^abacaxi|
Morango|^morango|
Pera|^pera|
Abacate|^abacate|
Goiaba|^goiaba|
Maracujá|^maracuja|
Pêssego|^pessego|
Ameixa|^ameixa|
Kiwi|^kiwi|
Tangerina|^tangerina;^mexerica;^ponkan;^poncan|
Tomate|^tomate|(salada):longa,cereja:grape,italiano:ital
Batata-doce|batata doce|
Batata|^batata|
Cebola|^cebola|roxa
Alho|^alho|
Cenoura|^cenoura|
Alface|alface|
Beterraba|beterraba|
Mandioca|^mandioca;aipim;macaxeira|
Inhame|inhame|
Abobrinha|abobrinha|
Abóbora|abobora;cabotia|
Chuchu|chuchu|
Pepino|^pepino|
Pimentão|pimentao|verde,vermelho,amarelo
Berinjela|berinjela|
Jiló|^jilo|
Quiabo|quiabo|
Vagem|vagem|
Repolho|repolho|(verde),roxo
Couve-flor|couve flor|
Couve|^couve|
Brócolis|brocolis;brocoli|
Rúcula|rucula|
Agrião|agriao|
Espinafre|espinafre|
Cheiro-verde|cheiro verde|
Salsinha|salsinha|
Cebolinha|cebolinha|
Coentro|coentro|
Gengibre|gengibre|
Sabão em pó|sabao po;^sab po;^sb po;lava roupas po;lava roupa po;detergente po;^det po;omo;lava roupas em po;sabao em po|
Sabão líquido|sabao liquido;sabao liq;^sab liq;lava roupas liquido;lava roupas liq;lava roupa liq;lava roupa liquido;^lv roupas liq|
Lava-roupas|lava roupas;lava roupa;^lv roupas|
Sabão em barra|sabao barra;^sab barra;sabao pedra;^sab pedra;sabao coco;sabao|
Amaciante|amaciante;^amac|concentrado:conc concent
Detergente|detergente;deterg;^det|
Desinfetante|desinfetante;desinf;^desin;pinho sol;pinho|
Limpador|limpador;multiuso;multi uso;^limp;veja;tira limo;tr limo|tira-limo:limo,perfumado:perf perfumada
Tira-manchas|tira manchas;tira mancha;alvejante;vanish|
Desodorizador|desodorizador;odorizador;bom ar|*
Pedra sanitária|pedra sanitaria;pedra sanit|
Inseticida|inseticida;sbp;baygon|
Fósforo|fosforo;fosforos|
Vela|^vela;^velas|
Pilha|pilha;pilhas|AA,AAA
Lâmpada|lampada;^lamp|*
Limpa-vidros|limpa vidros;limpa vidro|
Álcool|alcool;^alc|em gel:gel
Lustra-móveis|lustra moveis|
Saco de lixo|saco lixo;saco p lixo;^sc lixo|
Esponja de aço|esponja aco;^esp aco;la aco;palha aco;bombril;assolan|
Esponja|esponja;^esp|
Papel higiênico|papel higienico;papel hig;^pap hig;^ph;^pap higienico;neve|folha dupla:dupla fd fdupla,folha simples:simples fs,folha tripla:tripla ft|rolos
Papel-toalha|papel toalha;^pap toalha;toalha papel;^toalha||rolos
Guardanapo|guardanapo;^guard|
Papel-alumínio|papel aluminio;^pap alum||m
Filme de PVC|filme pvc;filme plastico||m
Filtro de café|filtro cafe;filtro papel;^filtro|
Carvão|carvao|
Sabonete|sabonete;^sabon;^sab|líquido:liquido liq
Creme dental|creme dental;^cr dental;^cr dent;^crem dent;creme dent;pasta dente;gel dental;colgate;sorriso|
Enxaguante bucal|enxaguante;^enxag;antisseptico bucal|
Fio dental|fio dental||m
Escova de dentes|escova dental;escova dente;escova dentes;^esc dental|
Shampoo|shampoo;xampu;^shamp;^sh|*
Condicionador|condicionador;^condic;^cond|*
Creme para pentear|creme pentear;^cr pentear|*
Creme de tratamento|creme tratamento;creme trat;creme capilar;mascara capilar|*
Desodorante|desodorante;^desod;^deso;^des aer|*
Absorvente|absorvente;^abs|*
Fralda|fralda;fraldas;pampers;huggies;babysec;mamypoko|*
Lenço umedecido|lenco umedecido;lencos umedecidos;lenco umed;toalha umedecida|
Lenço de papel|lenco papel|
Fórmula infantil|formula infantil;formula inf;aptamil;aptanutri;nestogeno;milnutri;nan comfor;nan supreme|*
Aparelho de barbear|aparelho barbear;ap barbear;barbeador;prestobarba|*
Algodão|algodao|
Hastes flexíveis|hastes flexiveis;haste flexivel;hastes flex;cotonete|
Ração|racao|*
Areia para gatos|areia|
`;
  // marcas e palavras comuns das etiquetas: ajudam a saber onde uma palavra acaba (o leitor gruda ou parte as palavras)
  const MARCAS = `tio joao camil prato fino solito urbano namorado kicaldo pantera dona benta nita globo sinha yoki caravelas uniao alto alegre soya liza coamo cocamar vitaliv gallo andorinha borges castelo cisne lebre pilao coracoes
melitta nescafe caboclo brasileiro italac jussara piracanjuba parmalat elege tirol lider moca ninho nestle itambe mococa quero heinz fugini elefante predilecta pomarola olé ole hemmer hellmanns arisco knorr sazon kitano maggi bonduelle
gomes costa coqueiro quaker royal oetker trakinas mabel marilan bauducco vitarella piraque nabisco oreo passatempo pullman wickbold seven boys visconti panco elma chips renata adria galo santa amalia nissin turma monica barilla dolly itubaina
skol brahma antarctica heineken itaipava budweiser amstel schin crystal minalba bonafonte valle maguary ades tampico leao matte qualy delicia doriana becel vigor aviacao president polenghi catupiry danone danoninho yakult batavo sadia perdigao seara aurora friboi swift
omo tixan ype ariel surf brilhante minuano urca downy comfort fofo mon bijou limpol limpou pinho ypeca veja ajax cif qboa candura super bombril assolan scotch brite neve personal mili sublime cotton scala snob kitchen dove lux palmolive protex rexona nivea francis phebo albany
colgate sorriso close oral sensodyne seda pantene elseve skala monange pampers huggies mamypoko always intimus sempre livre pedigree whiskas golden
original tradicional trad extra forte vacuo inst instantaneo virgem parafuso espaguete penne sabor morango chocolate baunilha laranja uva limao maracuja pessego coco cebola alho bacon frango carne galinha queijo natural neutro azul verde branco branca vermelho amarelo lavanda floral fresh classico
sem sal acucar lactose gluten integral light zero diet desnatado semidesnatado refinado cristal torrado moido flocos finos grossa fina media grande pequeno ralado solido oleo agua azeite em po liquido barra pedra gel aerosol roll spray refil sachê sache caixa pacote lata vidro pet garrafa bovina bovino suina resfriado congelado kg un und unid cx pct pc fd lt leve pague
preco por cod valida ate oferta varejo atacado partir de
doritos ruffles cheetos fandangos pringles lays sucrilhos kelloggs trident aptamil aptanutri nestogeno milnutri gatorade vanish sbp tang clight frimesa vale fertil sakura vicosa kibon forno minas bem brasil pileco nobre emporio broto legal native juan valdez prateleira suave tinto seco`.split(/\s+/).map(sem);
  const DE_MARCA = new Set('nescau toddy elefante sucrilhos sucrilho doritos ruffles cheetos fandangos pringles baconzitos lays tang clight qboa candida danone danoninho activia omo veja bombril assolan neve colgate sorriso sazon ades trident pampers huggies babysec mamypoko vanish sbp baygon aptamil aptanutri nestogeno milnutri nan gatorade powerade ninho social maizena del valle'.split(' '));
  // não ajudam ninguém a reconhecer a etiqueta: ficam fora do texto de baixo do nome
  const FORA_DO_SUB = new Set('moido moida vacuo sache lv lac liq bov bovino bovina fgo resf resfriado resfriada cong congelado congelada fat fatiado fatiada peca coz cozido iqf lav perf torr torrado trad tradicional litro litros quilo quilos int espag paraf vde bco gde osso'.split(' '));
  const MARCAS_DE_PAO = /\b(panco|pullman|wickbold|seven|visconti|nutrella|plusvita|plus)\b/, MARCAS_DE_SABONETE = /\b(protex|dove|lux|palmolive|nivea|granado|francis|phebo|johnson|albany|asepxia)\b/;
  // AS CARNES DO AÇOUGUE: vendidas por quilo, ficam juntas em "Carne", e o corte inteiro é o nome ("Pernil com osso" e "Pernil sem osso" são dois preços)
  const CARNES = new Set(('linguica salsicha hamburguer bacon carne-moida patinho acem miolo-de-alcatra alcatra contrafile picanha file-de-costela costela musculo coxao-mole coxao-duro fraldinha maminha cupim file-mignon paleta lagarto capa-de-file ponta-de-peito ' +
    'peito-bovino figado dobradinha rabada mocoto ossobuco carne-seca ancho chorizo prime-rib t-bone short-rib assado-de-tiras peixinho matambre lingua coracao-bovino bife espetinho kafta medalhao cordeiro carne-de-sol file-de-peito-de-frango peito-de-frango coxa-e-sobrecoxa ' +
    'asa-de-frango coxinha-da-asa meio-da-asa coracao-de-frango moela sassami pe-de-frango galinha pescoco dorso frango-a-passarinho frango-inteiro pernil bisteca copa-lombo lombo costelinha panceta sua toucinho torresmo pe-de-porco orelha-de-porco joelho-de-porco').split(' '));
  const PEIXES = new Set('tilapia merluza salmao camarao bacalhau'.split(' ')), DE_AVE = /frango|galinha|coxa|^asa|-asa$|moela|sassami|dorso|pescoco/, DE_PORCO = /pernil|bisteca|lombo|costelinha|panceta|toucinho|torresmo|porco/;
  const RUIDO_DE_CARNE = new Set('bov bovino bovina suino suina resf resfriado resfriada cong congelado congelada vacuo emb peca pecas pc pca corte cortes especial espec esp fresca fresco natural natura kg quilo oferta promocao tradicional trad carne carnes int inteiro inteira'.split(' '));
  const MARCAS_DE_CARNE = new Set('sadia perdigao seara aurora friboi swift maturatta frimesa nobre alegra minerva montana rezende copacol lar cvale levo canção cancao somave pifpaf bordon bassi estancia reserva'.split(' '));
  const CORTE_BONITO = Object.fromEntries('filé pé moída gaúcha coração médio Angus Wagyu Nelore Hereford Black Prime'.split(' ').map(p => [sem(p), p]));
  // o que não é marca no texto de baixo do nome
  const NAO_E_MARCA = new Set('t1 t2 t3 tp tp1 tp2 tipo classe tradicional tradic trad original orig classico classica comum normal padrao agulhinha polido'.split(' '));
  // palavras que só pedem o acento (ou a letra maiúscula) de volta quando a etiqueta vira texto bonito
  const ACENTO = Object.fromEntries('grão leão barão empório sinhá viçosa moça japonês sólido fértil mônica sachê pêssego pérgola espírito nescafé aviação perdigão pilão união joão ypê são açúcar maçã limão pão café óleo água sabão feijão macarrão leitão coração três corações maranhão sertão melitta nestlé itambé pérola jasmine grão grãos mamão melão requeijão linguiça hambúrguer saúde família açaí guaraná dúzia higiênico líquido orgânico solúvel cápsula vácuo tradição tio prato fino alto alegre'.split(' ').map(p => [sem(p), p]));
  const PEQUENAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'sem', 'em', 'para', 'p', 'c', 's', 'a', 'o']);

  const SEM_DIZER = new Set('uht pet tp tb tetra pack emb embalagem unidade unid pct pacote lata vidro caixa frasco garrafa leve pague rolo rolos metros po'.split(' ')); // (não ajudam a reconhecer)
  const PRODUTOS = [], VOCAB = new Set(), porPrimeira = [];
  LISTA.trim().split('\n').forEach((l) => {
    const [nome, jeitos, tp = '', conta = ''] = l.split('|'), marca = tp.startsWith('*'), tipos = [];
    (marca ? tp.slice(1) : tp).split(',').filter(Boolean).forEach((t) => {
      const [n0, ab = ''] = t.split(':'), comum = /^\(.*\)$/.test(n0), n = n0.replace(/[()]/g, '');
      const ps = sem(n).split(/[^a-z0-9]+/).filter(p => p && !PEQUENAS.has(p) && p !== 'folha');
      tipos.push({ nome: n, comum, palavras: [...new Set([ps[ps.length > 1 && /^(agua|zero)$/.test(ps[0]) ? 1 : 0]].concat(ab.split(' ').filter(Boolean)))], id: sem(n).replace(/[^a-z0-9]+/g, '-') });
    });
    const p = { id: sem(nome).replace(/[^a-z0-9]+/g, '-'), nome, marca, tipos, conta };
    jeitos.split(';').forEach((j0) => { const [j, outroNome] = j0.split('='), so1 = j[0] === '^', ps = (so1 ? j.slice(1) : j).split(' ').filter(x => !PEQUENAS.has(x) || j.split(' ').length === 1); ps.forEach(x => VOCAB.add(x)); porPrimeira.push({ ps, so1, p, curto: ps.join('').length, nome: outroNome || '' }); });
    PRODUTOS.push(p);
  });
  const porId = new Map(PRODUTOS.map(p => [p.id, p]));
  const DIVIDE = [...new Set(porPrimeira.map(j => j.ps[0]).concat(...PRODUTOS.map(p => [].concat(...p.tipos.map(y => y.palavras)))))].filter(x => x.length >= 4).sort((a, b) => b.length - a.length);

  // -------------------------------------------------------------------
  //  Palavras parecidas (o leitor troca uma letra de vez em quando)
  // -------------------------------------------------------------------
  function distancia(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let ant = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const at = [i]; let menor = i; for (let j = 1; j <= b.length; j++) { at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (at[j] < menor) menor = at[j]; } if (menor > max) return max + 1; ant = at; }
    return ant[b.length];
  }
  /** A palavra da etiqueta (t) é esta do dicionário (p)? Vale igual, abreviada ("REFRIG") ou com uma letra trocada pelo leitor. */
  function casa(t, p) {
    if (t === p) return true;
    if (p.length >= 6 && t.length >= 4 && p.startsWith(t)) return true;
    if (VOCAB.has(t) || t.length < 5 || p.length < 5) return false;
    return t[0] === p[0] && distancia(t, p, p.length >= 8 ? 2 : 1) <= (p.length >= 8 ? 2 : 1);
  }
  /** O leitor lê "IJ" como "U", "RN" como "M"…: se trocando vira uma palavra conhecida, é ela. */
  const TROCAS = [['u', 'ij'], ['m', 'rn'], ['rn', 'm'], ['vv', 'w'], ['cl', 'd'], ['ii', 'u'], ['li', 'h']];
  const consertar = (t) => { if (t.length < 4 || VOCAB.has(t)) return t; for (const [a, b] of TROCAS) { let i = t.indexOf(a); while (i >= 0) { const x = t.slice(0, i) + b + t.slice(i + a.length); if (VOCAB.has(x)) return x; i = t.indexOf(a, i + 1); } } return t; };
  /* ("feij" também é o começo de "feijao": como palavra inteira vale pouco) */
  const CONHECIDAS = new Set(MARCAS.concat(...PRODUTOS.map(p => [].concat(...p.tipos.map(y => y.palavras))), ...VOCAB).filter(x => x.length > 1)), COMECOS = new Set([...CONHECIDAS].filter(x => x.length < 7 && [...CONHECIDAS].some(y => y.length > x.length && y.startsWith(x))));
  /**
   * Onde uma palavra acaba. ls: as letras lidas; vaos: o vão (em pontos, na altura de 48) entre cada uma e a anterior. O vão sozinho engana (cada tipo de letra
   * tem o seu): escolhe a divisão em que os vãos grandes viram espaço e sobram mais palavras conhecidas e menos letras soltas.
   */
  function espacar(ls, vaos) {
    const n = ls.length; if (!n) return ''; const o = vaos.slice(1).sort((a, b) => a - b), med = o.length ? o[Math.floor(o.length * .4)] : 0, meio = Math.max(6.5, Math.min(med + 4.5, 13)), txt = ls.map(c => sem(c) || c);
    const num = (c) => c >= '0' && c <= '9', esp = (i) => (num(txt[i - 1]) && num(txt[i]) ? 3.2 : 0) + (/[.,]/.test(txt[i - 1] + txt[i]) ? 6 : 0) - Math.max(-6, Math.min(4, (vaos[i] - meio) * .62)); // quanto custa pôr um espaço aqui (negativo: o vão é grande)
    const vale = (a, b) => { const p = txt.slice(a, b).join(''), l = b - a; if (CONHECIDAS.has(p)) return COMECOS.has(p) && b < n && ls.slice(b, b + 1).join('').match(/[A-Za-zÀ-ú]/) && vaos[b] < 15 ? -.7 : l >= 4 ? -1.5 - .55 * Math.min(l, 12) : l === 3 ? -1.4 : -.7; if (/^\d+([.,]\d+)?(kg|g|ml|l|lt|un|m)$/.test(p) || /^\d+[.,]\d\d$/.test(p)) return -2; if (/^t\d$|^\d+x\d+(kg|g|ml|l|m)$/.test(p)) return -1.6; if (/^\d+$/.test(p) || /^r?\$$/.test(p)) return 0; if (l === 1) return 1.8; if (l === 2) return .9; return 0; };
    const M = [0], de = [0]; for (let j = 1; j <= n; j++) { let m = Infinity, d = 0; for (let i = Math.max(0, j - 26); i < j; i++) { let c = M[i] + vale(i, j) + (i ? esp(i) : 0); if (c < m) { let no = 0; for (let k = i + 1; k < j; k++) no += Math.max(0, -esp(k)); c += no * (j - i >= 4 && CONHECIDAS.has(txt.slice(i, j).join('')) ? .25 : .9); if (c < m) { m = c; d = i; } } } M.push(m); de.push(d); }
    const R = []; for (let j = n; j > 0; j = de[j]) R.unshift(ls.slice(de[j], j).join('')); return R.join(' ').replace(/\s+/g, ' ').trim();
  }
  /** "FEIJA0" → "feijao"; "5KG" continua "5kg" (só mexe em palavra com mais letras do que números). */
  const letras = (t) => { const n = (t.match(/\d/g) || []).length; return n && n < t.length / 2 && !/^\d+([.,]\d+)?(kg|g|grs?|ml|lt?|lts|und?|unid|mt?s?|rolos?|caps|sache?s?)$/.test(t) && !/^t\d$/.test(t) ? t.replace(/0/g, 'o').replace(/1/g, 'i').replace(/5/g, 's').replace(/8/g, 'b') : t; };
  const palavras = (s) => sem(s).replace(/(\d)[.,](\d)/g, '$1,$2').replace(/([a-z]{3,}?)(\d{1,4}(?:,\d+)?(?:kg|gr?|ml|lt?))(?![a-z0-9])/g, '$1 $2').replace(/\btipo\s*(\d)\b/g, 't$1').split(/[^a-z0-9,]+/).map(x => consertar(letras(x.replace(/^,+|,+$/g, '')))).filter(Boolean);

  // -------------------------------------------------------------------
  //  O TAMANHO: { n, u } com u = 'g' | 'ml' | 'un' | 'kg' (vendido por quilo); x = quantos no pacote; m = metros de cada rolo
  // -------------------------------------------------------------------
  const MEDIDA = { kg: ['g', 1000], g: ['g', 1], gr: ['g', 1], grs: ['g', 1], mg: null, l: ['ml', 1000], lt: ['ml', 1000], lts: ['ml', 1000], ml: ['ml', 1], litro: ['ml', 1000], litros: ['ml', 1000], quilo: ['g', 1000], quilos: ['g', 1000], kilo: ['g', 1000], kilos: ['g', 1000], grama: ['g', 1], gramas: ['g', 1] };
  /** Os enganos comuns do leitor dentro de um tamanho: "5OOG" → "500G", "T15KG" → "T1 5KG", "IKG" → "1KG", "SKG" → "5KG". */
  function arrumar(s) {
    return String(s).toUpperCase().replace(/×/g, 'X').replace(/([.,])\s*[.,]+(?=\d)/g, ',').replace(/(\d)\s*([.,])\s*(\d)/g, '$1$2$3')
      .replace(/T(?:IPO)?\.?\s*([12])(?=\d+(?:[.,]\d+)?\s*(?:KG|K6)\b)/g, ' T$1 ')
      .replace(/(\d)O+(?=[\dOGMKL]|UN)/g, (m) => m[0] + '0'.repeat(m.length - 1)).replace(/(\d)[O]+(?=\d*\s*(?:G|ML|KG|L)\b)/g, (m) => m[0] + '0'.repeat(m.length - 1))
      .replace(/(^|[^A-Z0-9])[IL|!](?=\s?(?:KG|LT|L)\b)/g, '$11').replace(/(^|\s)[IL|!]{2}(?=\s?KG\b)/g, '$1 1').replace(/(^|[^A-Z0-9])S(?=\s?K[GC6]\b)/g, '$15').replace(/\bK6\b/g, 'KG').replace(/(\d\s?)K[C6]\b/g, '$1KG').replace(/\bC[I1L|!](\d{1,2})\b/g, 'C/$1').replace(/(^|\s)([CS])[I1|!]\s+(?=[A-ZÀ-Ú]{4})/g, '$1$2/ ').replace(/(\d)\s*K\s*G\b/g, '$1KG').replace(/(\d)\s*M\s*L\b/g, '$1ML')
      .replace(/(\d)\s*ML\b/g, '$1ML');
  }
  const num = (s) => Number(String(s).replace(',', '.'));
  function tamanhoDe(texto, produto) {
    const s = ' ' + arrumar(texto).replace(/\b(?:PRECO|PREÇO|VALOR)?\s*(?:POR|P\/|\/)\s*(?:1\s*)?(?:KG|KILO|QUILO|LITRO|LT|L|100\s*(?:G|ML)|UN\w*|METRO|M)\b/g, ' ') + ' ', un = /(?:UN|UND|UNID|UNIDADES?|PCS?|ROLOS?|RL|RLS|SACHES?|SACHE|CAPS|CAPSULAS?|FLS?|FOLHAS?|FD)\b/;
    const r = {}; let m;
    const rolo = produto && produto.conta === 'rolos';
    // pacote: "12X350ML", "6 X 1L", "C/12 350ML"
    if ((m = /(\d{1,2})\s*(?:X|UN\w*\s*DE)\s*(\d{1,4}(?:[.,]\d{1,3})?)\s*(KG|GRS?|G|ML|LTS?|LITROS?|L)\b/.exec(s))) { const d = MEDIDA[m[3].toLowerCase()]; r.n = Math.round(num(m[2]) * d[1]); r.u = d[0]; if (Number(m[1]) > 1) r.x = Number(m[1]); return r; }
    if (rolo) {
      if ((m = /(\d{1,3})\s*(?:MTS?|METROS?|M)\b/.exec(s))) r.m = Number(m[1]);
      const q = /\bL(?:EVE|V|E)?\.?\s*(\d{1,2})\s*(?:E\s*)?P(?:AGUE|G|AG|GUE)?\.?\s*\d{1,2}\b/.exec(s) || /(\d{1,2})\s*X\s*\d{1,3}\s*M/.exec(s) || /(\d{1,2})\s*(?:UN\w*|ROLOS?|RLS?|R)\b/.exec(s) || /\bC(?:OM)?\s*[\/.]?\s*(\d{1,2})\b/.exec(s) || /(?:^|\s)(\d{1,2})(?=\s)/.exec(s);
      if (q) { r.n = Number(q[1]); r.u = 'un'; return r; }
      return r.m ? null : null;
    }
    if (produto && produto.conta === 'm') { const q = /(\d{2})\s*(?:CM)?\s*X\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:MTS?|METROS?|M)\b/.exec(s), w = q || /()(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:MTS?|METROS?|M)\b/.exec(s); return w && num(w[2]) > 0 ? Object.assign({ n: Math.round(num(w[2]) * 100), u: 'cm' }, w[1] ? { x: Number(w[1]) } : {}) : null; }
    // o último tamanho do nome é o que vale ("LEITE PO NINHO 400G", "SAB PO OMO 1,6KG")
    const re = /(\d{1,4}(?:[.,]\d{1,3})?)\s*(KGS?|GRAMAS?|GRS?|G|ML|LTS?|LITROS?|L|QUILOS?|KILOS?)\b/g; let ult = null;
    while ((m = re.exec(s))) { const d = MEDIDA[m[2].toLowerCase().replace(/^kgs$/, 'kg')]; let n = d && num(m[1]) * d[1]; if (d && d[0] === 'g' && d[1] === 1000 && /^\d{3}$/.test(m[1])) n /= 100; /* ("105KG": o leitor perdeu a vírgula de 1,05) */ if (d && n > 0 && n <= 60000) ult = { n: Math.round(n), u: d[0] }; }
    if (ult) { const q = /\b(?:C(?:OM)?\s*\/?\s*|PACK\s*|PCT\s*|FD\s*|CX\s*)(\d{1,2})\b(?!\s*(?:KG|G|ML|L|%))/.exec(s); if (q && Number(q[1]) > 1 && ult.u === 'ml' && produto && /^(cerveja|refrigerante|coca-cola|agua-mineral|guarana.*|suco|leite|energetico|fanta|sprite|pepsi)$/.test(produto.id)) ult.x = Number(q[1]); return ult; }
    if ((m = /\bDUZIA|\bDZ\b/.exec(s))) return { n: 12, u: 'un' };
    if ((m = new RegExp('(\\d{1,4})\\s*' + un.source).exec(s)) || (m = /(?<!VIT\w*\s*)\bC(?:OM)?\s*\/?\s*(\d{1,3})\b(?!\s*%|[.,]\d)/.exec(s)) || (m = /\bL(?:EVE|V)?\.?\s*(\d{1,2})\s*P(?:AGUE|G)?\.?\s*\d{1,2}\b/.exec(s))) { const n = Number(m[1]); if (n > 1) return { n, u: 'un' }; }
    if (produto && produto.conta === 'un' && (m = /(?:^|\s)(\d{1,3})(?=\s)/.exec(s)) && Number(m[1]) > 1) return { n: Number(m[1]), u: 'un' };
    if (/(?:^|[^A-Z0-9])(?:KG|KILO|QUILO|GRANEL)(?=[^A-Z0-9]|$)/.test(s)) return { n: 1000, u: 'kg' }; // vendido por quilo
    return null;
  }
  const br = (n, casas) => n.toFixed(casas === undefined ? 2 : casas).replace('.', ',');
  const curto = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',');
  function textoDoTamanho(t, produto) {
    if (!t) return '';
    if (t.u === 'kg') return 'por kg'; if (t.u === 'cm') return (t.x ? t.x + ' cm × ' : '') + curto(t.n / 100) + ' m';
    const b = t.u === 'g' ? (t.n >= 1000 ? curto(t.n / 1000) + ' kg' : t.n + ' g') : t.u === 'ml' ? (t.n >= 1000 ? curto(t.n / 1000) + ' L' : t.n + ' ml') : t.n + ' ' + (produto && produto.conta === 'rolos' ? (t.n === 1 ? 'rolo' : 'rolos') : 'un');
    return (t.x ? t.x + ' × ' : '') + b + (t.m ? ' de ' + t.m + ' m' : '');
  }
  const mesmoTamanho = (a, b) => !a && !b ? true : !!a && !!b && a.u === b.u && a.n === b.n && ((a.x || 1) === (b.x || 1) || (a.u === 'cm' && (!a.x || !b.x))) && (!a.m || !b.m || a.m === b.m);
  /** Quanto custa 1 kg, 1 litro ou 1 unidade: { v: centavos, de: 'kg' | 'litro' | 'rolo' | 'metro' | 'unidade' } ou null (quando é o próprio preço). */
  function porMedida(centavos, t, produto) {
    if (!t || !(centavos > 0) || t.u === 'kg') return null;
    if (t.u === 'cm') return { v: centavos * 100 / t.n, de: 'metro' };
    const total = t.n * (t.x || 1);
    if (t.u === 'g') return total === 1000 && !t.x ? null : { v: centavos * 1000 / total, de: 'kg' };
    if (t.u === 'ml') return total === 1000 && !t.x ? null : { v: centavos * 1000 / total, de: 'litro' };
    if (t.m) return { v: centavos / (total * t.m), de: 'metro' };
    return total > 1 ? { v: centavos / total, de: produto && produto.conta === 'rolos' ? 'rolo' : 'unidade' } : null;
  }

  // -------------------------------------------------------------------
  //  O PRODUTO
  // -------------------------------------------------------------------
  /** Acha o produto do dicionário no texto: { p, usadas: [posições das palavras] } ou null. Vale o que aparece primeiro e, no mesmo lugar, o mais completo. */
  function acharProduto(ws) {
    let ini = 0; while (ini < ws.length - 1 && ehMedida(ws[ini])) ini++; // (a primeira palavra de verdade: um código ou um "KG" solto na frente não conta)
    for (let i = 0; i < Math.min(ws.length, 5 + ini); i++) {
      let melhor = null;
      for (const j of porPrimeira) {
        if (j.so1 && i && i !== ini) continue;
        const exata = ws[i] === j.ps[0]; if (!exata && ((j.so1 && j.ps[0].length < 6) || !casa(ws[i], j.ps[0]))) continue; // ("^cha": só igualzinho; "^laranja": pode vir "LARANJ")
        const usadas = [i]; let ok = true;
        for (let k = 1; k < j.ps.length; k++) { let x = -1; for (let y = i + 1; y < ws.length; y++) if (usadas.indexOf(y) < 0 && (casa(ws[y], j.ps[k]) || (j.ps[k].length >= 4 && ws[y].startsWith(j.ps[k])))) { x = y; break; } if (x < 0) { ok = false; break; } usadas.push(x); }
        if (!ok) continue;
        const nota = j.ps.length * 100 + (exata ? 50 : 0) + j.curto; if (!melhor || nota > melhor.nota) melhor = { nota, p: j.p, usadas, nome: j.nome };
      }
      if (melhor && melhor.p.id === 'refrigerante') for (let y = i + 1; y < ws.length; y++) { // "REFRIG COCA COLA 2L" é a Coca-Cola
        const j = porPrimeira.find(z => z.ps[0] === ws[y] && /^(coca-cola|guarana-antarctica|fanta|sprite|pepsi)$/.test(z.p.id) && z.ps.every(w => ws.indexOf(w, y) >= 0)); if (j) return { p: j.p, usadas: melhor.usadas.concat(j.ps.map(w => ws.indexOf(w, y))), nome: '' };
      }
      if (melhor) return melhor;
    }
    return null;
  }
  /** O leitor grudou as palavras ("FEIJAOCARIOCAKICALDO1KG"): separa as que conhece. */
  function separar(t) {
    if (t.length < 9 || VOCAB.has(t) || /^\d+$/.test(t)) return [t];
    let melhor = null;
    for (const p of DIVIDE) { // (o mais comprido que encaixa no começo; com uma letra errada, só as palavras de 5 letras ou mais)
      if (t.startsWith(p)) { melhor = { a: p, corte: p.length }; break; }
      if (p.length < 5 || t[0] !== p[0]) continue;
      const igual = t.slice(0, p.length), menos = t.slice(0, p.length - 1);
      if (menos[menos.length - 1] === p[p.length - 1] && distancia(menos, p, 1) <= 1) { melhor = { a: p, corte: p.length - 1 }; break; }
      if (distancia(igual, p, 1) <= 1) { melhor = { a: p, corte: p.length }; break; }
    }
    if (!melhor) { const m = /^([a-z]{3,})(\d.*)$/.exec(t); return m ? [m[1], m[2]] : [t]; }
    const resto = t.slice(melhor.corte), m = /^(.*?[a-z])(\d+(?:,\d+)?(?:kg|g|ml|l|lt|un))$/.exec(resto); return [melhor.a].concat(m ? separar(m[1]).concat(m[2]) : resto ? separar(resto) : []);
  }
  const ehMedida = (w) => /^\d+(,\d+)?(kg|g|gr|grs|ml|l|lt|lts|un|und|unid|m|mts?|cm|mm|rolos?|rls?|caps|fls?|dz)?$/.test(w) || /^(kg|g|ml|l|m|cm|mm|gr|un|und|unid|unidades?|gramas?|litros?|quilos?|metros?|lt|cx|pct|pc|fd|pt|bdj|vd|sc|gf|dz|duzia|cada|x)$/.test(w) || /^\d+x\d+/.test(w) || /^(c|l|lv|p|pg)\d+(p|pg)?\d*$/.test(w);
  const PARA = { c: 'com', s: 'sem', p: 'para' };
  function bonita(w, i) {
    if (PARA[w]) return PARA[w];
    if (i && PEQUENAS.has(w)) return w;
    if (/^t\d$/.test(w)) return w.toUpperCase();
    const a = ACENTO[w] || w; return a.charAt(0).toUpperCase() + a.slice(1);
  }
  /**
   * O nome da etiqueta (ou o que foi digitado): { p: id ou '', nome, tipo, sub, tam, chave, texto }.
   * Sem produto no dicionário, o nome é o próprio texto ("Nutella"); e a comparação é pelas palavras.
   */
  function produtoDe(texto, tamDado) {
    const limpo = String(texto || '').replace(/\s+/g, ' ').trim(); let ws = palavras(arrumar(limpo)); if (!ws.length) return null;
    let a = acharProduto(ws);
    if (!a || ws.some(w => w.length > 11 && !VOCAB.has(w))) { const s = [].concat(...ws.map(separar)); const b = s.length > ws.length ? acharProduto(s) : null; if (b) { ws = s; a = b; } }
    let partida = false; // ("PI CAN HA BOVI NA KG": o leitor partiu as palavras; junta tudo e procura de novo)
    const med = (w) => w.length > 1 && ehMedida(w); if (!a && ws.filter(w => /^[a-z]{1,3}$/.test(w) && !med(w)).length >= 2) { const s = separar(ws.filter(w => !med(w)).join('')), b = acharProduto(s); if (b) { ws = s; a = b; partida = true; } }
    let p = a ? a.p : null, usadas = new Set(a ? a.usadas : []);
    let tam = tamDado !== undefined ? tamDado : p && p.id === 'carne-moida' && /\bDE\s*[12]\s?[ªA°º'´`?*"^]?\s*KG\b/i.test(limpo) ? { n: 1000, u: 'kg' } : tamanhoDe(limpo.length && ws.join(' ').length > limpo.length ? ws.join(' ') : limpo, p); // ("moída de 2ª KG" não é um pacote de 2 kg)
    if (p && p.id === 'lava-roupas') p = porId.get(tam && tam.u === 'g' ? 'sabao-em-po' : 'sabao-liquido');
    if (p && p.id === 'sabonete' && /\b(po|barra|pedra)\b/.test(ws.join(' '))) p = porId.get(/\bpo\b/.test(ws.join(' ')) ? 'sabao-em-po' : 'sabao-em-barra');
    if (p && p.id === 'pao' && MARCAS_DE_PAO.test(ws.join(' ')) && !(tam && tam.n < 280)) p = porId.get('pao-de-forma'); // ("PAO PANCO TRADICIONAL 500G")
    if (p && p.id === 'sabao-liquido' && (MARCAS_DE_SABONETE.test(ws.join(' ')) || (tam && tam.u === 'ml' && tam.n <= 300))) p = porId.get('sabonete'); // ("SAB LIQ PROTEX 250ML")
    let tipo = null, iTipo = -1;
    if (p && p.id === 'saco-de-lixo') { const q = /(\d{2,3})\s*L(?:TS?|ITROS?)?\b/.exec(limpo.toUpperCase()); if (q) { tipo = { id: q[1] + 'l', nome: q[1] + ' L', palavras: [] }; const c = /(\d{1,3})\s*(?:UN\w*|SACOS?)\b|\bC(?:OM)?\s*\/?\s*(\d{1,3})\b/.exec(limpo.toUpperCase()); if (tamDado === undefined) tam = c ? { n: Number(c[1] || c[2]), u: 'un' } : null; } }
    if (p && p.id === 'fralda') { const k = ws.findIndex(w => /^(rn|p|m|g|gg|eg|xg|xxg|xxxg)$/.test(w)); if (k >= 0) { tipo = { id: ws[k], nome: ws[k].toUpperCase(), palavras: [] }; usadas.add(k); } }
    if (p && p.id === 'formula-infantil') { const k = ws.findIndex((w, i) => /^[1-4]$/.test(w) && i > 0); if (k >= 0) { tipo = { id: ws[k], nome: ws[k], palavras: [] }; usadas.add(k); } }
    if (p) ws.forEach((w, i) => { if (tipo && !tipo.comum || (usadas.has(i) && !p.tipos.some(y => y.palavras.includes(w))) || (w === 'gas' && /^(s|sem)$/.test(ws[i - 1] || ''))) return; const t = p.tipos.find(y => y.palavras.some(z => w === z || (z.length >= 6 && w.length >= 4 && z.startsWith(w)) || (w.length >= 6 && z.length >= 6 && !VOCAB.has(w) && w[0] === z[0] && distancia(w, z, 1) <= 1))); if (t) { tipo = t; iTipo = t.comum && w.slice(0, 4) !== sem(t.nome).slice(0, 4) ? -1 : i; if (!t.comum) usadas.add(i); } });
    const doNome = new Set(p ? sem(p.nome).split(/[^a-z0-9]+/).concat(tipo ? sem(tipo.nome).split(/[^a-z0-9]+/).concat(tipo.palavras) : []).filter(x => x.length > 1 && !PEQUENAS.has(x)) : []);
    const resto = ws.map((w, i) => [w, i]).filter(([w, i]) => (!usadas.has(i) || (DE_MARCA.has(w) && !(tipo && iTipo === i))) && !doNome.has(w) && (!ehMedida(w) || (w === '3' && ws[i + 1] === 'coracoes')) && !SEM_DIZER.has(w) && !(tipo && tipo.comum && i === iTipo) && !(w === 'gas' && /^(s|sem)$/.test(ws[i - 1] || '')));
    const inteiro = resto.filter(([w, i]) => !(PEQUENAS.has(w) && (usadas.has(i + 1) || doNome.has(ws[i + 1])))).map(x => x[0]); resto.forEach((x, k) => { resto[k] = x[0]; }); // (o "da" de "coxinha da asa" é do nome do produto)
    while (resto.length && PEQUENAS.has(resto[0])) resto.shift(); while (resto.length && PEQUENAS.has(resto[resto.length - 1])) resto.pop();
    const marcaConta = !p || p.marca; if (partida) resto.length = 0;
    let nome, sub, v; const carne = p && (CARNES.has(p.id) || PEIXES.has(p.id)) && tam && tam.u === 'kg';
    if (carne) { const k = corteDe(partida ? [] : inteiro, limpo, p.id); v = k.v; nome = p.nome + (tipo && !tipo.comum ? ' ' + tipo.nome : '') + (k.texto ? ' ' + k.texto : ''); sub = k.marca; }
    else if (p && !marcaConta) { nome = (a.nome || p.nome) + (tipo && !tipo.comum ? ' ' + tipo.nome : ''); const so = resto.filter(w => !FORA_DO_SUB.has(w)); while (so.length && PEQUENAS.has(so[so.length - 1])) so.pop(); while (so.length && PEQUENAS.has(so[0])) so.shift(); sub = (so.map(bonita).join(' ') + (tipo && tipo.comum && iTipo >= 0 && !FORA_DO_SUB.has(sem(tipo.nome)) ? ' ' + tipo.nome : '')).trim(); sub = sub.charAt(0).toUpperCase() + sub.slice(1); }
    else if (p) { nome = [p.nome].concat(resto.slice(0, 6).map(bonita)).join(' ') + (tipo ? ' ' + tipo.nome : ''); sub = ''; }
    else { const t = ws.filter(w => !ehMedida(w) && !SEM_DIZER.has(w)); while (t.length && PEQUENAS.has(t[t.length - 1])) t.pop(); while (t.length && PEQUENAS.has(t[0])) t.shift(); nome = t.slice(0, 7).map(bonita).join(' '); sub = ''; if (nome.replace(/[^A-Za-zÀ-ú]/g, '').length < 2) return null; } // (só "PCT" ou "UN": não é um produto)
    const ch = p && !marcaConta ? p.id + (tipo && !tipo.comum ? '/' + tipo.id : '') + (carne && v.length ? '+' + v.join('-') : '') : '';
    return Object.assign({ p: p ? p.id : '', nome, tipo: tipo ? tipo.id : '', comum: !!(tipo && tipo.comum), sub: sub.slice(0, 60), tam, chave: ch, texto: limpo.slice(0, 120) }, carne ? { v } : {});
  }
  /** O que diz o corte de uma carne: { texto: 'com osso', v: ['com', 'osso'] (para comparar), marca: 'Sadia' }. ws: as palavras que sobraram do nome; limpo: o texto inteiro; id: o produto. */
  function corteDe(ws, limpo, id) {
    const M = [], ruido = (w) => /^([123][ao]?|primeira|segunda|terceira)$/.test(w) || (w.length < 3 && !PEQUENAS.has(w)) || (RUIDO_DE_CARNE.has(w) && !(id === 'espetinho' && /^carnes?$/.test(w))) || (/^(frango|fgo|aves?)$/.test(w) && DE_AVE.test(id)) || (w === 'porco' && DE_PORCO.test(id)) || w === 'boi';
    const l = ws.map(w => PARA[w] || w).filter((w) => { if (MARCAS_DE_CARNE.has(w)) { M.push(bonita(w)); return false; } return true; }).map(w => (ruido(w) ? '' : w)); // ('' = não diz nada; a ligação que vinha antes dela sai junto)
    const R = l.filter((w, i) => w && !(PEQUENAS.has(w) && (!l[i + 1] || PEQUENAS.has(l[i + 1]))));
    const d = /(?:^|\s)(?:DE\s*)?([123])\s?[ªA°º'´`?*"^]?(?=\s|$)/.exec(limpo.toUpperCase().replace(/\s+KG\b.*$/, '')), g = d ? d[1] : /PRIMEIRA/i.test(limpo) ? '1' : /SEGUNDA/i.test(limpo) ? '2' : '';
    return { texto: R.map(w => CORTE_BONITO[w] || w).concat(g ? 'de ' + g + 'ª' : []).join(' '), v: R.filter(w => !PEQUENAS.has(w) || /^(com|sem)$/.test(w)).concat(g ? g + 'a' : []), marca: M.join(' ') };
  }
  const ehCarne = (id) => CARNES.has(id), iFeira = (id) => PRODUTOS.findIndex(p => p.id === id), ehFeira = (id) => { const i = iFeira(id); return i >= iFeira('banana') && i <= iFeira('gengibre'); }; // (frutas e verduras: têm tipos, não marcas)
  /** O que a pessoa escreveu, do jeito de uma etiqueta: "arroz 5 kg" → "arroz 5kg"; "picanha por kg" → "picanha KG". */
  const digitado = (s) => String(s || '').replace(/(\d)\s+(kg|g|ml|l|un|rolos?)\b/gi, '$1$2').replace(/(^|\s)(?:o|por|p\/)\s*(?:quilo|kilo|kg)\b/gi, ' KG').replace(/\s+/g, ' ').trim();
  const nomeComTamanho = (x) => x.nome + (x.tam ? ' ' + textoDoTamanho(x.tam, porId.get(x.p)) : '');

  // -------------------------------------------------------------------
  //  É O MESMO ITEM? (a marca não conta, o tamanho conta)
  // -------------------------------------------------------------------
  const semTam = (s) => palavras(s).filter(w => !ehMedida(w) && !PEQUENAS.has(w));
  const FRACO = .71; // pode ser o mesmo corte ("Pernil" e "Pernil com osso"): só vale se não houver outro melhor
  const corteDoItem = (x) => x.v || (produtoDe(x.texto || x.nome, x.tam) || {}).v || [];
  /** 0 a 1. Com o produto no dicionário: 1 se é o mesmo (e o tipo não briga). Sem ele: quanto as palavras batem. Tamanho diferente é sempre 0. */
  function parecido(a, b) {
    const n = semOCorte(a, b); if (n < .7 || a.p !== b.p || !(CARNES.has(a.p) || PEIXES.has(a.p)) || !a.tam || a.tam.u !== 'kg') return n;
    const s = corteDoItem(a), t = corteDoItem(b), k = (l) => l.slice().sort().join(' '); if (k(s) === k(t)) return n;
    const [m, M] = s.length <= t.length ? [s, t] : [t, s]; return m.every(w => M.includes(w)) && !(s.includes('com') && t.includes('sem')) && !(s.includes('sem') && t.includes('com')) ? Math.min(n, FRACO) : 0;
  }
  function semOCorte(a, b) {
    if (!mesmoTamanho(a.tam, b.tam)) return 0;
    const pa = porId.get(a.p), pb = porId.get(b.p);
    if (pa && pb && !pa.marca && !pb.marca) {
      if (pa.id !== pb.id) return 0;
      if (a.tipo === b.tipo) return 1;
      const ta = pa.tipos.find(t => t.id === a.tipo), tb = pa.tipos.find(t => t.id === b.tipo), comum = pa.tipos.some(t => t.comum);
      if (!ta && !tb) return 0; // (saco de 50 L e de 100 L)
      if (!ta || !tb) return (ta || tb).comum ? 1 : comum || pa.tipos.every(t => !t.comum && /^(integral|zero|em-gel|com-gas|concentrado|liquido|caipira|de-codorna)$/.test(t.id)) ? 0 : .8; // um não diz o tipo: se existe um tipo comum, é ele
      return 0;
    }
    if ((pa && !pa.marca) || (pb && !pb.marca)) return 0;
    if (pa && pb && pa.id === pb.id && (a.tipo || '') !== (b.tipo || '')) return 0;
    const x = semTam(a.texto || a.nome), y = semTam(b.texto || b.nome); if (!x.length || !y.length) return 0;
    const [menor, maior] = x.length <= y.length ? [x, y] : [y, x], foi = new Set(); let n = 0;
    const bate = (s, t) => s === t || (s.length >= 3 && t.length >= 3 && (s.startsWith(t) || t.startsWith(s))) || (s.length >= 5 && t.length >= 5 && distancia(s, t, 1) <= 1);
    menor.forEach((s) => { const i = maior.findIndex((t, k) => !foi.has(k) && bate(s, t)); if (i >= 0) { foi.add(i); n++; } });
    if (pa && pb && pa.id !== pb.id) return 0;
    if (menor.length === 1 && maior.length > 2 && pa) return 0; // "Cerveja" sozinha não é qualquer cerveja
    const nota = n / menor.length; return nota < .7 ? 0 : nota;
  }

  // -------------------------------------------------------------------
  //  A MARCA
  // -------------------------------------------------------------------
  const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  /** Do texto de baixo do nome, só a marca: { nome: 'Tio João', ws: ['tio', 'joao'] (para comparar) }. id: o produto (o tipo comum dele, como "carioca", não é marca). */
  function marcaDe(sub, id) {
    const p = porId.get(id), comuns = new Set(p ? [].concat(...p.tipos.filter(t => t.comum).map(t => t.palavras.concat(sem(t.nome).split(' ')))) : []);
    const w = String(sub || '').trim().split(/\s+/).map(x => [x, sem(x).replace(/[^a-z0-9]/g, '')]).filter(x => x[1]);
    const l = w.filter(([, k], i) => !NAO_E_MARCA.has(k) && !comuns.has(k) && !(k === 'longo' && w[i + 1] && w[i + 1][1] === 'fino') && !(k === 'fino' && i && w[i - 1][1] === 'longo'));
    while (l.length && PEQUENAS.has(l[l.length - 1][1])) l.pop(); while (l.length && PEQUENAS.has(l[0][1])) l.shift();
    return { nome: maiuscula(l.map(x => x[0]).join(' ')), ws: l.map(x => x[1]).filter(x => !PEQUENAS.has(x)) };
  }
  const MARCA = new Set(MARCAS);
  /** "sta" é "santa", "t" é "tio" (a primeira letra é a mesma, e as outras vêm na ordem). */
  const abrevia = (c, l) => { if (c[0] !== l[0] || c.length >= l.length) return false; let i = 0; for (const x of l) if (x === c[i]) i++; return i >= c.length; };
  const quaseIgual = (a, b) => { const n = Math.min(a.length, b.length), d = n >= 8 ? 2 : n >= 5 ? 1 : 0; return a === b || (d > 0 && !(MARCA.has(a) && MARCA.has(b)) && distancia(a, b, d) <= d); };
  /** O app conhece todas as palavras desta marca? (Uma que ele não conhece pode ser uma conhecida mal lida.) */
  const marcaConhecida = (ws) => ws.length > 0 && ws.every(w => w.length < 3 || MARCA.has(w));
  /** As palavras de duas marcas: 2 = a mesma; 1 = uma diz mais que a outra ("Pilão" e "Pilão Extra Forte"); 0 = são duas marcas (ou uma das etiquetas não diz). */
  function marcasBatem(a, b) {
    if (!a.length || !b.length) return a.length === b.length ? 2 : 0;
    if (quaseIgual(a.join(''), b.join('')) || a.slice().sort().join('') === b.slice().sort().join('')) return 2;
    const [m, M] = a.length <= b.length ? [a, b] : [b, a], foi = new Set(); let fortes = 0;
    for (const w of m) { let i = M.findIndex((z, k) => !foi.has(k) && quaseIgual(w, z)); if (i >= 0) { if (w.length >= 4 || MARCA.has(w)) fortes++; } else i = M.findIndex((z, k) => !foi.has(k) && (abrevia(w, z) || abrevia(z, w))); if (i < 0) return 0; foi.add(i); }
    return !fortes ? 0 : m.length === M.length ? 2 : 1;
  }

  // -------------------------------------------------------------------
  //  O PREÇO (em centavos)
  // -------------------------------------------------------------------
  const RE_PRECO = /(?:^|[^\d.,])(\d{1,3}(?:\.\d{3})|\d{1,4})\s?[,.]\s?(\d{2})(?!\d|\s?(?:KG|G|ML|L|M)\b)/g;
  /** "24,99" | "24.99" | "1.299,00" → centavos, ou 0. */
  function centavos(t) { const m = /^\D*(\d{1,3}(?:\.\d{3})+|\d{1,5})(?:[,.](\d{1,2}))?\D*$/.exec(String(t || '').trim()); if (!m) return 0; const r = Number(m[1].replace(/\./g, '')), c = m[2] ? (m[2].length === 1 ? Number(m[2]) * 10 : Number(m[2])) : 0; return r * 100 + c; }
  const reais = (c) => br(c / 100).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const SO_CENTAVOS = /^\s*[^\d,.]{0,2}[,.'´`]\s?\d{2}\D?\s*$/; // (",88", ou "L,88": o algarismo dos reais não foi lido)
  const pelaMetade = (l) => /^[\d\s.,:;'´`?!|\\()°-]{2,9}$/.test(l.u) && /\d/.test(l.u) && /[?!|\\()°]/.test(l.u) && l.u.replace(/\D/g, '').length <= 6; // ("11?5": um número em que um algarismo não foi lido)
  const NAO_E_NOME = /pre[cç]o|valid|oferta|promo|^cod|^un\b|varejo|atacado|cliente|clube|cart[aã]o|a partir|^cada|^por\b|^de\b|economi|desconto|aproveit|imperd|^r\$|^rs\b|www|sac\b|^cx\b(?!\s*[a-z]{4})|^emb|leve \d.*pague|pague.*leve|^ean\b|^data|^loja|^setor/i;
  const PORQUILO = /(?:POR|P\/|\/)\s*(?:1\s*)?(?:KG|KILO|QUILO|LITRO|LT|L|100\s*(?:G|ML)|UN\w*|METRO|MT|M)\b|^\s*(?:1\s*)?(?:KG|LITRO|LT|L|100\s*(?:G|ML))\s*[=:]?\s*R?\$?\s*\d/i;

  /**
   * As linhas do leitor viram: { preco, certeza, virgula, outro, nome, p, tipo, sub, tam, chave, texto, falta } (falta: '' = completo, 'preco' ou 'nome').
   * linhas: [{ t, c, x, y, w, h }]. O preço é o número com a letra mais alta; o nome, as linhas com letras que não são do rodapé.
   */
  /** As linhas arrumadas, os números que podem ser o preço (do mais alto para o mais baixo) e o melhor deles. */
  function precosDe(linhas) {
    const L = (linhas || []).filter(l => l && l.t).map(l => Object.assign({}, l, { u: String(l.t).toUpperCase().trim(), cx: l.x + l.w / 2, cy: l.y + l.h / 2 }));
    if (!L.length) return { L, P: [], bom: null };
    const digitos = (s) => s.replace(/\D/g, '');
    const P = []; // os candidatos a preço
    L.forEach((l) => {
      let u = l.u.replace(/R\s?\$|R\s?S(?=\s?\d)|\bR(?=\s?\d)|[*"%^~°º”“]/g, ' ').trim(); if (/^[\d\s.,;:'´`-]+$/.test(u) && digitos(u).length < 7) u = u.replace(/\s+/g, '').replace(/(\d)[;:'´`-]+(?=\d{2}$)/, '$1,'); // ("1 9.25", "6;59")
      const d = digitos(u);
      if (!d || /\d{1,2}\/\d{1,2}(\/\d{2,4})?|\d{1,2}-\d{1,2}-\d{2,4}/.test(u) || d.length >= 7 && !/[,.]\d{2}(?!\d)/.test(u)) return;
      if (/^\s*\d+([.,]\d+)?\s*(KG|G|GR|ML|L|LT|UN|M)\s*$/.test(u) || /^(COD|REF|EAN|LOTE|CX)\b/.test(u)) return;
      const quilo = PORQUILO.test(u); let m; RE_PRECO.lastIndex = 0; let achou = false;
      const aj = u.replace(/(\d)\s?[,.]\s?[O]{2}(?!\w)/g, '$1,00').replace(/(\d[,.])O(\d)/g, '$10$2').replace(/(\d[,.]\d)O(?!\w)/g, '$10');
      while ((m = RE_PRECO.exec(aj))) { const v = Number(m[1].replace('.', '')) * 100 + Number(m[2]); achou = true; if (v > 0) P.push({ v, h: l.h, c: l.c, virgula: true, quilo, l }); RE_PRECO.lastIndex = m.index + m[0].length - 1 > m.index ? m.index + m[0].length : RE_PRECO.lastIndex; }
      if (achou) return;
      const so = aj.replace(/\b(UN|UND|CADA|KG|POR|DE|A)\b|%/g, ' ').trim();
      if (/^[\d\s.,:'´`-]{1,8}$/.test(so) && !/[A-Z]{2}/.test(so)) P.push({ d: digitos(so), h: l.h, c: l.c, virgula: false, quilo, l });
    });
    P.sort((a, b) => b.h - a.h);
    // "24" grande com o "99" pequeno ao lado, no alto
    const juntar = (a) => {
      if (a.v) return a;
      const viz = P.filter(x => x !== a && x.d && x.d.length === 2 && x.h < a.h * .95 && x.h > a.h * .2 && x.l.x > a.l.cx && x.l.x - (a.l.x + a.l.w) < a.h * .7 && Math.abs(x.l.cy - a.l.cy) < a.h * .8)[0];
      if (viz && a.d.length <= 4) return Object.assign({}, a, { v: Number(a.d) * 100 + Number(viz.d), virgula: true, c: Math.min(a.c, viz.c), com: viz });
      return a.d.length >= 3 && a.d.length <= 6 ? Object.assign({}, a, { v: Number(a.d) }) : a;
    };
    let bom = null;
    for (const a of P.filter(x => !x.quilo).concat(P.filter(x => x.quilo))) { const j = juntar(a); if (j.v) { if (!bom || (j.h >= bom.h * .999)) { bom = j; } break; } if (!bom && a.h > 0 && a.d && a.d.length <= 2) { bom = j; break; } }
    return { L, P, bom };
  }
  /** O preço escrito nesta linha (com a vírgula), ou 0. */
  function precoDaLinha(l) { const { bom } = precosDe([l]); return bom && bom.v && bom.virgula ? bom.v : 0; }
  /** As linhas que podem ter o preço (no máximo 4): [{ l, soCentavos, poucos }]. soCentavos: só os centavos foram achados; os reais estão à esquerda deles. */
  function ondeEstaOPreco(linhas) {
    const { L, P, bom } = precosDe(linhas), R = [], ja = new Set(), por = (l, soCentavos, poucos) => { const de = linhas.find(x => x.x === l.x && x.y === l.y && x.w === l.w); if (de && !ja.has(de)) { ja.add(de); R.push({ l: de, soCentavos, poucos }); } };
    const soCent = L.filter(l => SO_CENTAVOS.test(l.u) && !(bom && bom.com && bom.com.l === l)).sort((a, b) => b.h - a.h).slice(0, 2);
    if (bom) { if (bom.com) ja.add(linhas.find(x => x.x === bom.com.l.x && x.y === bom.com.l.y)); if (soCent.indexOf(bom.l) < 0) por(bom.l, false, !bom.v); }
    soCent.forEach(l => por(l, true, false));
    const maior = Math.max(0, ...P.map(a => a.h)); L.filter(l => pelaMetade(l) && l.h > maior * .9).sort((a, b) => b.h - a.h).slice(0, 1).forEach(l => por(l, false, false)); // (por pedaços, cada algarismo tem outra chance)
    P.filter(a => !a.quilo && a.h >= maior * .5 && (a.v || a.d.length >= 2)).forEach(a => por(a.l, false, !a.v && a.d.length <= 2));
    return R.slice(0, 4);
  }
  /**
   * As linhas do leitor viram: { preco, firme, certeza, virgula, outro, nome, p, tipo, sub, tam, chave, texto, falta } (falta: '' = completo, 'preco' ou 'nome').
   * linhas: [{ t, c, x, y, w, h }]; pedacos: os preços lidos de novo, por pedaços ([{ v, certo, c, H, linha }]). O preço é o número com a letra mais alta; o nome, as
   * linhas com letras que não são do rodapé. firme: 3 = as duas leituras do preço bateram; 2 = uma só, mas clara; 1 = uma só; 0 = as duas não batem.
   */
  function entender(linhas, pedacos) {
    const D = precosDe(linhas), { L, P } = D; let bom = D.bom; if (!L.length) return null;
    const Q = (pedacos || []).filter(p => p && p.v > 0).sort((a, b) => b.H - a.H); let mais = Q[0] || null; if (mais) { const q = Q.find(p => p !== mais && p.H > mais.H * .88 && String(p.v).length > String(mais.v).length && String(p.v).endsWith(String(mais.v))); if (q) mais = q; }
    // os algarismos mais altos mandam (a caixa da linha engana: a dos centavos no alto é mais baixa do que parece)
    if (mais && bom) { const da = Q.find(p => linhas[p.linha] && bom.l.x === linhas[p.linha].x && bom.l.y === linhas[p.linha].y); if (da !== mais && mais.H > (da ? da.H : bom.h * .62) * 1.12) { const l = linhas[mais.linha], c = P.find(a => a.l.x === l.x && a.l.y === l.y && a.v); bom = c || null; } }
    const digitos = (s) => s.replace(/\D/g, '');
    const A = bom && bom.v ? bom : null, daLinha = (p, l) => !!linhas[p.linha] && linhas[p.linha].x === l.x && linhas[p.linha].y === l.y, B = bom ? Q.find(p => daLinha(p, bom.l) || (bom.com && daLinha(p, bom.com.l))) || null : mais; // (a segunda leitura tem que ser do mesmo número)
    let preco = 0, firme = 0, certeza = 0;
    if (A && B && A.v === B.v) { preco = A.v; firme = B.repete ? 2 : 3; certeza = Math.max(A.c, B.c); } else if (A && B) {
      const a = String(A.v), b = String(B.v); // (uma das leituras perdeu o primeiro algarismo: vale a inteira)
      if (a.endsWith(b) && A.virgula) { preco = A.v; firme = 1; certeza = A.c; } else if (b.endsWith(a) && B.certo) { preco = B.v; firme = 2; certeza = B.c; }
      else if (A.com) { preco = B.v; firme = B.certo ? 2 : 0; certeza = B.c; } else if (B.certo && !A.virgula) { preco = B.v; firme = 2; certeza = B.c; } else if (A.virgula && !B.certo) { preco = A.v; firme = 1; certeza = A.c; } else { preco = B.certo ? B.v : A.v; firme = 0; certeza = Math.min(A.c, B.c); }
    } else if (B) { preco = B.v; firme = B.certo ? 2 : 1; certeza = B.c; } else if (A) { preco = A.v; firme = A.virgula ? 1 : 0; certeza = A.c; }
    // o número maior da etiqueta saiu ilegível ("1?7"): o que sobrou é outro preço (o do quilo, o do atacado). Também não serve o "R$ 1,95/KG" escrito na linha do nome
    const doLido = B && mais === B && linhas[B.linha] ? L.find(l => l.x === linhas[B.linha].x && l.y === linhas[B.linha].y) : bom && bom.l, ilegivel = doLido && L.find(l => l !== doLido && pelaMetade(l) && l.h > doLido.h * .9);
    if (preco && doLido && (ilegivel || (PORQUILO.test(doLido.u) && /[A-ZÀ-Ú]{4}/.test(doLido.u.replace(/LITRO|QUILO|KILO|METRO|UNID\w*/g, ''))))) { preco = 0; firme = 0; }
    const torto = !!(B && B.forma === false); if (torto) firme = 0; // (leu 7 onde a forma é de 1, ou o contrário: esta leitura não vale sozinha)
    if (preco && mais) { const cego = L.some(l => !Q.some(p => linhas[p.linha] && linhas[p.linha].x === l.x && linhas[p.linha].y === l.y) && (SO_CENTAVOS.test(l.u) || /^\s*\d{1,2}\s*$/.test(l.u)) && l.h * .6 > mais.H * 1.25); if (cego) { preco = 0; firme = 0; } }
    const resolvidas = new Set(Q.filter(p => p.certo).map(p => linhas[p.linha]).filter(Boolean).map(l => l.x + ',' + l.y)); if (bom && bom.com) resolvidas.add(bom.com.l.x + ',' + bom.com.l.y);
    const doPreco = mais && linhas[mais.linha] ? linhas[mais.linha].h : bom ? bom.h : 0, duvida = !preco || torto || L.some(l => /^\s*[,.'´`]?\s?\d{1,2}\D?\s*$/.test(l.u.replace(/R\s?[S$]/, '')) && /\d/.test(l.u) && !resolvidas.has(l.x + ',' + l.y) && !(bom && bom.l.x === l.x && bom.l.y === l.y) && l.h > doPreco * .45 && !(mais && Math.abs(l.cy - (linhas[mais.linha] || l).y - (linhas[mais.linha] || l).h / 2) < mais.H * .8 && l.x > (linhas[mais.linha] || l).x + (linhas[mais.linha] || l).w * .5 && l.x < (linhas[mais.linha] || l).x + (linhas[mais.linha] || l).w + mais.H * 1.2));
    let outro = 0; const maiorH = Math.max(0, ...P.map(a => a.h));
    if (preco) for (const a of P) if (a.v && a.virgula && !a.quilo && a.v !== preco && !(bom && a.v === bom.v) && a.h >= maiorH * .3 && a.v < preco * 5 && a.v * 5 > preco) { outro = a.v; break; }
    // o nome: as linhas com palavras, de cima para baixo (a embalagem que aparece na moldura tem letra maior do que a do preço: não conta)
    const altura = Math.max(bom ? bom.h : mais ? mais.H * 1.5 : 1e9, ilegivel ? ilegivel.h : 0); L.forEach((l) => { const n = l.t.replace(/\s*(?:R\s?[S$]\s?\d{1,4}\s?[.,]\s?\d{2}.*|\d{1,4}\s?[.,]\s?\d{2}\s*\/\s*(?:\d+\s*)?(?:KG|KC|LT?|UN\w*|100\s?(?:G|ML)|M)\b.*)$/i, ''); if (n !== l.t && /[A-Za-z]{3}/.test(n)) { l.t = n; l.u = n.toUpperCase(); } });
    const nomes = L.filter(l => /[A-ZÀ-Ú]{3}/.test(l.u) && !NAO_E_NOME.test(l.u.trim()) && digitos(l.u).length < 9 && l.h <= altura * 1.05 && !(PORQUILO.test(l.u) && /\d/.test(l.u)) && !/^[^A-ZÀ-Ú]*$/.test(l.u));
    L.filter(l => nomes.indexOf(l) < 0 && /^[A-Z]{2}\b.*\d/.test(l.u) && !/^(UN|KG|CX|RS|R\$|PC|DE|OU|EM|SO)\b/.test(l.u) && !/\d[.,]\d{2}(?!\d)/.test(l.u) && digitos(l.u).length < 7 && nomes.some(n => l.cy > n.cy && l.cy - n.cy < n.h * 1.5 && l.h > n.h * .7 && l.h < n.h * 1.4 && Math.abs(l.x - n.x) < n.h * 1.5)).forEach(l => nomes.push(l));
    nomes.sort((a, b) => a.cy - b.cy);
    // duas linhas na mesma altura: a da esquerda primeiro
    for (let i = 1; i < nomes.length; i++) if (Math.abs(nomes[i].cy - nomes[i - 1].cy) < Math.min(nomes[i].h, nomes[i - 1].h) * .5 && nomes[i].x < nomes[i - 1].x) { const t = nomes[i]; nomes[i] = nomes[i - 1]; nomes[i - 1] = t; }
    const melhorAltura = Math.max(0, ...nomes.map(l => l.h)), usados = nomes.filter(l => l.h >= melhorAltura * .5).slice(0, 4), texto = usados.map(l => l.t.trim()).join(' ');
    const soltos = L.filter(l => usados.indexOf(l) < 0 && digitos(l.u).length < 7 && !PORQUILO.test(l.u) && !/PARTIR|ATACADO|ACIMA/.test(l.u) && /\d\s*(KG|G|GR|ML|L|LT|UN|M)\b|\bKG\b|^\s*\d{1,2}\s*(UN|ROLOS)/.test(l.u)).map(l => l.t).join(' ');
    let prod = texto ? produtoDe(texto) : null;
    if (prod && !prod.tam) { const t = tamanhoDe(soltos, porId.get(prod.p)); if (t) { const q = produtoDe(texto, t); if (q) prod = q; } }
    if (prod && prod.tam && !prod.tam.m && (porId.get(prod.p) || {}).conta === 'rolos') { const m = /\b(\d{2,3})\s*(?:MTS?|METROS?|M)\b/.exec(arrumar(soltos)); if (m) prod.tam = Object.assign({}, prod.tam, { m: Number(m[1]) }); } // ("30M" numa linha só dele)
    const cNome = usados.length ? Math.min(...usados.map(l => l.c)) : 0;
    return Object.assign({ preco, firme, duvida, certeza, virgula: !!(A && A.virgula), outro, cNome, falta: !prod ? 'nome' : !preco ? 'preco' : '' }, prod || { p: '', nome: '', tipo: '', sub: '', tam: null, chave: '', texto: '' });
  }

  // -------------------------------------------------------------------
  //  A TV DO AÇOUGUE (ou uma tabela de preços): muitas linhas, cada uma com um nome e o preço do quilo
  // -------------------------------------------------------------------
  const KG = { n: 1000, u: 'kg' };
  /** "69,90", "R$ 69.90 KG", "6990" → 6990 (só o preço, no fim da linha); ou 0. */
  const precoNoFim = (u) => { const m = /(?:^|[^\d.,])(\d{1,3})\s?[.,'´`]\s?(\d{2})\D{0,2}(?:\/?\s*(?:KG|KC|K6|KILO|QUILO|UN|CADA))?\s*$/.exec(u) || /^(?:R\s?[S$]\s?)?(\d{1,3})(\d{2})(?:\s*\/?\s*KG)?\s*$/.exec(u); return m ? Number(m[1]) * 100 + Number(m[2]) : 0; };
  /** Tira do fim da linha o preço, o "R$" e o "KG": "PICANHA KG R$ 69,90" → "PICANHA". */
  const semPreco = (u) => u.replace(/(?:R\s?[S$]\s?)?\d{1,3}\s?[.,'´`]\s?\d{2}\D{0,2}(?:\/?\s*(?:KG|KILO|QUILO|UN|CADA))?\s*$/, '').replace(/[\s.:_=-]*R\s?[S$]\s*$/, '').replace(/[\s._·:=-]+$/, '').trim();
  const contaLetras = (u) => u.replace(/[^A-ZÀ-Ú]/g, '').length;
  /** Os títulos e os nomes das colunas: "AÇOUGUE", "OFERTAS DO DIA", "BOVINOS", "PRODUTO", "CLUBE"… */
  const TITULO = /^(?:D[OAE]S?|E|O|A|P\/|POR|PARA|COM|SO|HOJE|DIA|SEMANA|ACOUGUE|CASA|CARNES?|CORTES?|BOVIN[OA]S?|SUIN[OA]S?|AVES?|FRANGOS?|PEIXES?|OFERTAS?|PROMOC(?:AO|OES)|ESPECIA(?:L|IS)|PRODUTOS?|DESCRICAO|ITEM|ITENS|PRECOS?|VALOR(?:ES)?|NORMAL|VAREJO|ATACADO|CLUBE|CLIENTE|CARTAO|KG|KILO|QUILO|UN|CADA|R\$|APROVEITE|CONFIRA|VALID[OA]S?|ATE|TABELA|LISTA|NOSSOS?|MELHOR(?:ES)?)+$/;
  const ehTitulo = (u) => TITULO.test(sem(u).toUpperCase().replace(/[\s.:!,-]+/g, '')) && !/^(D[AEO]|COM|SEM|[CS]\/)\s/.test(u); // (sem os espaços: o leitor separa o S de "OFERTA S"; "DE FRANGO" é a segunda metade de um nome)
  /**
   * As linhas do leitor viram [{ texto, preco, outro, c: certeza, y, x }], de cima para baixo. O preço está na mesma linha do nome (a TV vista de baixo entorta as linhas: vale a
   * inclinação de cada nome) ou, nos quadros, embaixo dele. Um nome em duas linhas com um preço só vira um. Os títulos ("AÇOUGUE", "BOVINOS") não têm preço: ficam de fora.
   */
  function tabela(linhas) {
    const L = (linhas || []).filter(l => l && l.t && l.c > .5).map(l => ({ u: String(l.t).toUpperCase().trim(), c: l.c, x: l.x, y: l.y, w: l.w, h: l.h, g: l.g || 0, cx: l.x + l.w / 2, cy: l.y + l.h / 2 })), P = [], N = [];
    L.forEach((l) => { const v = precoNoFim(l.u), n = semPreco(l.u), q = contaLetras(n.replace(/\b(KG|UN|CADA|R\$|RS|POR|QUILO|KILO)\b/g, '')); if (v && q >= 3) N.push(Object.assign(l, { n, v })); else if (v) P.push(Object.assign(l, { v })); else if (q >= 3) N.push(Object.assign(l, { n: l.u, tit: ehTitulo(l.u) })); });
    // "69" grande e "90" pequeno ao lado, no alto: cada um veio numa linha
    L.filter(l => !l.v && /^(?:R\s?[S$]\s?)?\d{1,3}[.,]?$/.test(l.u)).forEach((l) => { const z = L.find(k => k !== l && !k.v && /^[.,]?\d{2}$/.test(k.u) && k.h < l.h * .95 && k.x > l.cx && k.x - (l.x + l.w) < l.h * .7 && Math.abs(k.cy - l.cy) < l.h * .8); if (z) P.push(Object.assign({}, l, { v: Number(l.u.replace(/\D/g, '')) * 100 + Number(z.u.replace(/\D/g, '')), w: z.x + z.w - l.x, c: Math.min(l.c, z.c) })); });
    // a inclinação de um nome: a mediana dos compridos que estão perto
    N.forEach((n) => { const q = N.filter(x => x.w > x.h * 4 && Math.abs(x.cy - n.cy) < n.h * 5).map(x => x.g).sort((a, b) => a - b); n.k = Math.tan(q.length ? q[q.length >> 1] : n.g); });
    const livres = () => N.filter(n => !n.v && !n.p && !n.tit), soltos = () => P.filter(p => !p.de), ligar = (n, p) => { n.p = p; p.de = n; };
    const D = (n, p) => Math.abs(n.cy + n.k * (p.cx - n.cx) - p.cy), pares = [];
    // 1) o preço à direita, na mesma linha
    N.filter(n => !n.v && (!n.tit || /^(FRANGO|PEIXE|CARNE)\b/.test(n.n))).forEach(n => P.forEach((p) => { if (p.cx < n.x + n.w * .8 || D(n, p) > Math.max(n.h, p.h * .5) * .75) return; if (N.some(z => z !== n && z.x > n.x + n.w * .6 && z.x + z.w < p.x + p.w * .5 && Math.abs(n.cy + n.k * (z.cx - n.cx) - z.cy) < n.h * .8)) return; pares.push({ n, p, d: D(n, p) + Math.max(0, p.x - n.x - n.w) * .02 }); }));
    pares.sort((a, b) => a.d - b.d).forEach(({ n, p }) => { if (!n.p && !p.de) ligar(n, p); });
    // 2) o preço embaixo do nome (um quadro para cada carne)
    const baixo = []; livres().forEach(n => soltos().forEach((p) => { const dy = p.cy - n.cy, lado = Math.min(n.x + n.w, p.x + p.w) - Math.max(n.x, p.x); if (dy > n.h * .6 && dy < n.h * 2 + p.h * 2.2 && lado > Math.min(n.w, p.w) * .35) baixo.push({ n, p, d: dy }); }));
    baixo.sort((a, b) => a.d - b.d).forEach(({ n, p }) => { if (!n.p && !p.de) ligar(n, p); });
    // 3) o nome em duas linhas: a outra metade está logo acima ou logo embaixo, começa no mesmo lugar e não tem preço
    N.filter(n => n.p).forEach((n) => { const o = livres().filter(m => Math.abs(m.cy - n.cy) < (m.h + n.h) * .75 && Math.abs(m.cy - n.cy) > n.h * .5 && (Math.abs(m.x - n.x) < n.h * .8 || Math.abs(m.cx - n.cx) < n.h * .8) && m.h > n.h * .7 && m.h < n.h * 1.4).sort((a, b) => Math.abs(a.cy - n.cy) - Math.abs(b.cy - n.cy))[0]; if (!o) return; const meio = (o.cy + n.cy) / 2 + n.k * (n.p.cx - n.cx), embaixo = n.p.cx < n.x + n.w; if (!embaixo && Math.abs(n.p.cy - meio) > Math.max(n.h, n.p.h * .5) * .9) return; // (o preço fica no meio das duas linhas)
      n.n = o.cy < n.cy ? o.n + ' ' + n.n : n.n + ' ' + o.n; o.p = n.p; o.metade = true; n.cy = Math.min(n.cy, o.cy); });
    return N.filter(n => (n.v || n.p) && !n.metade).map((n) => {
      const ou = n.p ? soltos().find(p => p !== n.p && D(n, p) < n.h * .6 && p.x > n.p.x && p.x - n.p.x - n.p.w < n.w && p.v < n.p.v * 2 && p.v * 2 > n.p.v) : null; if (ou) ou.de = n;
      return { texto: n.n.replace(/\bK[C6]\b/g, 'KG').replace(/\s+/g, ' ').trim(), preco: n.v || n.p.v, outro: ou ? ou.v : 0, c: n.p ? Math.min(n.c, n.p.c) : n.c, x: n.x, y: n.cy };
    }).sort((a, b) => a.y - b.y);
  }
  /** Uma linha da TV vira o que se registra: por quilo, a não ser que o nome diga outro tamanho ("CARVAO 4KG"). Devolve o mesmo que produtoDe, com "carne" (fica na linha Carne) ou null. */
  function daTabela(texto) {
    const t = String(texto || '').replace(/\b(?:POR\s+)?(?:KG|KILO|QUILO)\b(?!\s*\d)/gi, (m, i, s) => (/\d\s*$/.test(s.slice(0, i)) && !/\bDE\s*[123]\s*$/i.test(s.slice(0, i)) ? m : ' ')).replace(/\s+/g, ' ').trim(), so = produtoDe(t); if (!so) return null;
    const fixo = so.tam && so.tam.u !== 'kg', r = fixo ? so : produtoDe(t, so.p && !CARNES.has(so.p) && !PEIXES.has(so.p) ? (t === String(texto).trim() ? null : KG) : KG); return Object.assign(r, { carne: !fixo && (!r.p || CARNES.has(r.p) || PEIXES.has(r.p)) });
  }

  // -------------------------------------------------------------------
  //  O QUE FOI FALADO (ou digitado numa linha só): "arroz 5 quilos 24,99 feijão 1 quilo 7,98"
  // -------------------------------------------------------------------
  const UNIDADES = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 };
  const DEZENAS = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
  const CENTENAS = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900 };
  /** Os números por extenso viram algarismos ("vinte e quatro" → "24"; "meio quilo" → "500 gramas"). */
  function algarismos(s) {
    const w = sem(s).replace(/r\$\s*/g, ' ').replace(/\bmeio quilo\b|\bmeio kg\b/g, ' 500 gramas ').replace(/\bmeio litro\b/g, ' 500 ml ').replace(/\bquilo e meio\b/g, ' 1,5 quilo ').replace(/\blitro e meio\b/g, ' 1,5 litro ').split(/\s+/).filter(Boolean), r = [];
    for (let i = 0; i < w.length; i++) {
      let n = 0, j = i, achou = false, ult = '';
      for (; j < w.length; j++) {
        const x = w[j].replace(/[.,;]+$/, ''), fim = x !== w[j];
        if (x === 'e' && achou && (UNIDADES[w[j + 1]] || DEZENAS[(w[j + 1] || '').replace(/[.,;]+$/, '')] || UNIDADES[(w[j + 1] || '').replace(/[.,;]+$/, '')])) {
          const y = (w[j + 1] || '').replace(/[.,;]+$/, ''); if ((ult === 'c') || (ult === 'd' && UNIDADES[y] && UNIDADES[y] < 10)) continue; break; // "vinte e quatro" junta; "quatro e noventa" não (são reais e centavos)
        }
        if (CENTENAS[x] && !achou) { n += CENTENAS[x]; ult = 'c'; } else if (DEZENAS[x] && (!achou || ult === 'c')) { n += DEZENAS[x]; ult = 'd'; } else if (UNIDADES[x] && (!achou || ult === 'c' || (ult === 'd' && UNIDADES[x] < 10))) { n += UNIDADES[x]; ult = 'u'; } else break;
        achou = true; if (fim) { j++; break; }
      }
      if (achou) { r.push(String(n)); i = j - 1; if (/[,;]$/.test(w[i]) ) r.push(';'); } else r.push(w[i]);
    }
    return r.join(' ');
  }
  /** Devolve [{ …produtoDe, preco }] na ordem em que foram falados. Cada preço fecha um item. */
  function deFala(frase) {
    let s = ' ' + algarismos(frase) + ' ';
    s = s.replace(/\s(reais|real|conto|contos)\s+e\s+(\d{1,2})(\s+centavos?)?\s/g, ',$2 reais ').replace(/(\d+)\s*,\s*(\d{1,2}) reais/g, '$1,$2 reais').replace(/(\d)\s+(reais|real|contos?)\s/g, '$1,00 reais ').replace(/,(\d)\s+reais/g, ',0$1 reais').replace(/(\d),(\d\d),00/g, '$1,$2');
    s = s.replace(/\s(\d{1,3})\s+e\s+(\d{2})(?!\s*(?:kg|g|ml|l|litros?|quilos?|gramas?|rolos?|unidades?)\b)(?=[\s;.,]|$)/g, ' $1,$2 ').replace(/\s(\d{1,2}) centavos?\s/g, (m, c) => ' 0,' + c.padStart(2, '0') + ' ');
    const medida = /^\s*(kg|quilos?|kilos?|g|gr|gramas?|ml|mililitros?|l|lt|litros?|rolos?|un|unidades?|metros?|m)\b/, R = []; let ini = 0, m; const re = /(\d{1,4})[,.](\d{2})(?!\d)/g;
    while ((m = re.exec(s))) {
      const depois = s.slice(m.index + m[0].length); if (medida.test(depois)) continue;
      const v = Number(m[1]) * 100 + Number(m[2]), nome = s.slice(ini, m.index).replace(/\b(por|a|esta|custa|ta|é|e|preco|valor|reais|real|de|ta|tá|sai|no|na)\s*$/g, ' ').replace(/^[\s;.,]*(?:reais|real|centavos|e|mais|tambem|depois)?\b[\s;.,]*/g, ' ').replace(/;/g, ' ').trim();
      const resto = /^(?:\s*(?:reais|real)\b)?(?:\s*(o quilo|por quilo|o kg|por kg|no quilo)\b|\s*(?:cada(?: uma?)?|a unidade)\b)?/.exec(depois); ini = m.index + m[0].length + resto[0].length;
      const p = nome.replace(/[^a-z]/g, '').length >= 2 ? produtoDe(falado(nome)) : null; if (p) R.push(Object.assign(p, { preco: v }, resto[1] && !p.tam ? { tam: { n: 1000, u: 'kg' } } : {})); // ("picanha 69,90 o quilo")
    }
    const sobra = s.slice(ini).replace(/;/g, ' ').trim();
    const q = sobra.replace(/^[\s.,;]*(?:e|mais|tambem|depois)\s+/, ''), d = q.replace(/[^a-z]/g, '').length >= 3 ? produtoDe(falado(q)) : null; // (o que ficou sem preço, já escrito direito)
    return { itens: R, sobra: d ? nomeComTamanho(d) : '' };
  }
  const falado = (s) => s.replace(/(\d+(?:,\d+)?)\s*(?:quilos?|kilos?)\b/g, '$1kg').replace(/(\d+)\s*gramas?\b/g, '$1g').replace(/(\d+(?:,\d+)?)\s*litros?\b/g, '$1l').replace(/(\d+)\s*(?:mililitros?|ml)\b/g, '$1ml').replace(/\b(?:o|por) (?:quilo|kg)\b/g, 'kg');

  /** "Por quilo" num produto que quase nunca é vendido assim (arroz, café): deve ser um tamanho mal lido ("1KG" que virou "KG"). */
  const tamanhoEstranho = (x) => !!(x && x.tam && x.tam.u === 'kg' && x.p && !CARNES.has(x.p) && !PEIXES.has(x.p) && !ehFeira(x.p) && !/queijo|ricota|presunto|apresuntado|mortadela|salame|peito-de-peru|pao|biscoito|azeitona|castanha|amendoim|bala|bombom|racao|torrada/.test(x.p));
  return { tabela, daTabela, tamanhoEstranho, marcaDe, marcasBatem, marcaConhecida, ehCarne, ehFeira, FRACO, entender, espacar, ondeEstaOPreco, precoDaLinha, produtoDe, tamanhoDe, textoDoTamanho: (t, id) => textoDoTamanho(t, porId.get(id)), mesmoTamanho, porMedida: (c, t, id) => porMedida(c, t, porId.get(id)), parecido, nomeComTamanho, digitado, centavos, reais, deFala, sem, produto: (id) => porId.get(id), produtos: PRODUTOS, _algarismos: algarismos, _palavras: palavras, _separar: separar };
})();
if (typeof module !== 'undefined') module.exports = Etiqueta;
