import {
  Document,
  G,
  Image,
  Page,
  Path,
  Rect,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";

import type { ClanBookData } from "@/lib/queries/clan-book";
import type { ClanDetail } from "@/lib/queries/clan-detail";
import type { PersonDetail } from "@/lib/queries/persons";
import { formatPartialDate } from "@/lib/partialDate";
import { isNgoSurname } from "@/lib/surname";
import { ensurePdfFontRegistered, PDF_FONT_FAMILY } from "./registerFont";

const PAGE_W = 595;
const PAGE_H = 842;
const PAD = 30;
const PHOTO_W = 104;
const PHOTO_H = 139;

const styles = StyleSheet.create({
  page: { width: PAGE_W, height: PAGE_H, paddingTop: 28, paddingBottom: 28, paddingHorizontal: PAD, fontFamily: PDF_FONT_FAMILY, fontSize: 11.5, color: "#111111", backgroundColor: "#FFFFFF" },
  contentFrame: { marginLeft: -12, marginRight: -12, borderLeftWidth: 1.6, borderRightWidth: 1.6, borderColor: "#111111" },
  profileTitle: { textAlign: "center", fontSize: 16, fontWeight: 700, marginBottom: 8, letterSpacing: 1.1 },
  topDots: { width: 300, alignSelf: "center", marginTop: 2, marginBottom: 18, textAlign: "center", fontSize: 8, letterSpacing: 1.2 },
  headerArea: { position: "relative", minHeight: 0, paddingRight: 125 },
  row: { flexDirection: "row", alignItems: "flex-end", marginBottom: 8 },
  label: { fontSize: 11.5, marginRight: 5 },
  field: { flex: 1, minHeight: 18, borderBottomWidth: 0.55, borderBottomColor: "#777777", borderBottomStyle: "dotted", paddingBottom: 2 },
  shortField: { width: 92, minHeight: 15, borderBottomWidth: 0.55, borderBottomColor: "#777777", borderBottomStyle: "dotted", paddingBottom: 2 },
  mediumField: { width: 155, minHeight: 15, borderBottomWidth: 0.55, borderBottomColor: "#777777", borderBottomStyle: "dotted", paddingBottom: 2 },
  photoBox: { position: "absolute", right: 0, top: 0, width: PHOTO_W, height: PHOTO_H, borderWidth: 0.8, borderColor: "#888888", alignItems: "center", justifyContent: "center" },
  photo: { width: PHOTO_W, height: PHOTO_H, objectFit: "cover" },
  photoHint: { textAlign: "center", color: "#555555", fontSize: 9, lineHeight: 1.5 },
  sectionTitle: { fontSize: 11.5, fontWeight: 700, marginTop: 0, marginBottom: 6 },
  childrenTable: { borderWidth: 0.65, borderColor: "#777777", marginBottom: 17 },
  tableRow: { flexDirection: "row", minHeight: 23 },
  headerCell: { backgroundColor: "#F1F1F1", fontWeight: 700, textAlign: "center", justifyContent: "center" },
  cell: { paddingHorizontal: 5, paddingVertical: 3, justifyContent: "center", borderRightWidth: 0.5, borderBottomWidth: 0.5, borderColor: "#888888", fontSize: 11.5 },
  cStt: { width: 42, textAlign: "center" }, cName: { width: 205 }, cGender: { width: 74, textAlign: "center" }, cBirth: { width: 88, textAlign: "center" }, cNote: { width: 125 },
  bottomRow: { flexDirection: "row", alignItems: "flex-end", marginBottom: 8 },
  bottomLabel: { fontSize: 11.5, marginRight: 4 },
  halfField: { flex: 1, minHeight: 15, borderBottomWidth: 0.55, borderBottomColor: "#777777", borderBottomStyle: "dotted", paddingBottom: 2, marginRight: 18 },
  halfFieldLast: { flex: 1, minHeight: 15, borderBottomWidth: 0.55, borderBottomColor: "#777777", borderBottomStyle: "dotted", paddingBottom: 2 },
  noteTitle: { fontSize: 11.5, fontWeight: 700, marginTop: 10, marginBottom: 6 },
  noteLine: { minHeight: 23, borderBottomWidth: 0.55, borderBottomColor: "#777777", borderBottomStyle: "dotted", paddingBottom: 3, marginBottom: 3, fontSize: 11.5 },
});

interface Props { clan: ClanDetail; data: ClanBookData; photoByPersonId?: Map<string, string>; }

export function PersonProfileBookPdf({ clan, data, photoByPersonId }: Props) {
  ensurePdfFontRegistered();
  // Chỉ tạo trang hồ sơ cho người họ Ngô; tra cứu quan hệ trên toàn bộ dữ liệu
  // để vẫn giữ nguyên tên cha mẹ, vợ/chồng và các con khác họ.
  const personById = new Map(data.persons.map((p) => [p.id, p]));
  const spouseByPerson = new Map<string, string[]>();
  const childrenByPerson = new Map<string, string[]>();
  const fatherByChild = new Map<string, string>();
  const motherByChild = new Map<string, string>();
  for (const family of data.families) {
    if (family.husband_id && family.wife_id) { push(spouseByPerson, family.husband_id, family.wife_id); push(spouseByPerson, family.wife_id, family.husband_id); }
  }
  for (const [childId, familyId] of Object.entries(data.childToFamily)) {
    const family = data.families.find((f) => f.id === familyId); if (!family) continue;
    if (family.husband_id) { fatherByChild.set(childId, family.husband_id); push(childrenByPerson, family.husband_id, childId); }
    if (family.wife_id) { motherByChild.set(childId, family.wife_id); push(childrenByPerson, family.wife_id, childId); }
  }
  for (const ids of childrenByPerson.values()) ids.sort((a, b) => compareChildren(personById.get(a), personById.get(b)));
  const rootPerson = data.persons.find((person) => person.is_root);
  const rootGeneration = rootPerson?.generation ?? 1;
  // Vẫn nhận diện vợ/chồng của Thủy tổ để ghi đúng hàng Thủy tổ trên hồ sơ.
  const rootSpouseIds = new Set(rootPerson ? spouseByPerson.get(rootPerson.id) ?? [] : []);
  const people = [...data.persons]
    .filter((person) => isNgoSurname(person.full_name))
    .sort((a, b) => (a.generation ?? Number.MAX_SAFE_INTEGER) - (b.generation ?? Number.MAX_SAFE_INTEGER) || compareChildren(a, b) || a.full_name.localeCompare(b.full_name, "vi"));

  return <Document title={`Sổ gia phả - ${clan.name}`} author="Dòng Họ Việt" subject="Hồ sơ từng người trong sổ gia phả">
    <NgoFiveGenerationTreePage data={data} />
    {people.map((person) => {
      const spouses = (spouseByPerson.get(person.id) ?? []).map((id) => personById.get(id)).filter((p): p is PersonDetail => !!p);
      const children = unique(childrenByPerson.get(person.id) ?? []).map((id) => personById.get(id)).filter((p): p is PersonDetail => !!p);
      const father = personById.get(fatherByChild.get(person.id) ?? "");
      const mother = personById.get(motherByChild.get(person.id) ?? "");
      const spouseText = spouses.map((p) => p.full_name).join("; ");
      const spouseBirthText = spouses.map((p) => formatPartialDate({ date: p.birth_date, precision: p.birth_date_precision ?? null })).filter(Boolean).join("; ");
      const spousePlace = spouses.map((p) => p.birth_place).filter(Boolean).join("; ");
      const birth = formatPartialDate({ date: person.birth_date, precision: person.birth_date_precision ?? null });
      const death = formatPartialDate({ date: person.death_date, precision: person.death_date_precision ?? null });
      const lifespan = person.lifespan_years ?? "";
      const saint = person.saint_name ? person.saint_name : "";
      const generation = person.is_root || rootSpouseIds.has(person.id) ? "Thủy tổ" : person.generation == null ? "" : String(Math.max(1, person.generation - rootGeneration));
      const photo = photoByPersonId?.get(person.id);
      const noteLines = splitNote(person.bio ?? "");

      return <Page key={person.id} size="A4" style={styles.page} wrap={false}>
        <Text style={styles.profileTitle}>GIA PHẢ DÒNG HỌ NGÔ</Text>
        <Text style={styles.topDots}>................................................................................</Text>
        <View style={styles.headerArea}>
          <View style={styles.row}><Text style={styles.label}>Họ và tên:</Text><Text style={styles.field}>{person.full_name}</Text><Text style={[styles.label, { marginLeft: 12 }]}>Tên thánh:</Text><Text style={styles.mediumField}>{saint}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Tên thường gọi:</Text><Text style={styles.field}>{person.nickname ?? ""}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Cha:</Text><Text style={styles.mediumField}>{father?.full_name ?? ""}</Text><Text style={[styles.label, { marginLeft: 12 }]}>Mẹ:</Text><Text style={styles.field}>{mother?.full_name ?? ""}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Đời thứ:</Text><Text style={styles.shortField}>{generation}</Text><Text style={[styles.label, { marginLeft: 12 }]}>Ngày, tháng, năm sinh:</Text><Text style={styles.field}>{birth}</Text></View>
          <View style={styles.row}><Text style={styles.label}>Thành tựu sự nghiệp:</Text><Text style={styles.field}> </Text></View>
          <View style={styles.row}><Text style={styles.label}>Vợ/Chồng:</Text><Text style={styles.field}>{spouseText}</Text></View>
          <View style={[styles.row, { marginBottom: 0 }]}><Text style={styles.label}>Năm sinh:</Text><Text style={styles.shortField}>{spouseBirthText}</Text><Text style={[styles.label, { marginLeft: 12 }]}>Quê quán:</Text><Text style={styles.field}>{spousePlace}</Text></View>
          <View style={styles.photoBox}>{photo ? <Image src={photo} style={styles.photo} /> : <Text style={styles.photoHint}>(Ảnh 3x4)</Text>}</View>
        </View>
        <Text style={styles.sectionTitle}>THÔNG TIN CÁC CON</Text>
        <View style={styles.childrenTable}>
          <View style={styles.tableRow}><Text style={[styles.cell, styles.cStt, styles.headerCell]}>STT</Text><Text style={[styles.cell, styles.cName, styles.headerCell]}>Họ và tên con</Text><Text style={[styles.cell, styles.cGender, styles.headerCell]}>Nam / Nữ</Text><Text style={[styles.cell, styles.cBirth, styles.headerCell]}>Năm sinh</Text><Text style={[styles.cell, styles.cNote, styles.headerCell]}>Ghi chú</Text></View>
          {Array.from({ length: Math.max(5, children.length) }, (_, i) => children[i] ?? null).map((child, i) => <View style={styles.tableRow} key={`${person.id}-child-${i}`}><Text style={[styles.cell, styles.cStt]}>{i + 1}</Text><Text style={[styles.cell, styles.cName]}>{child?.full_name ?? ""}</Text><Text style={[styles.cell, styles.cGender]}>{child ? (child.gender === "M" ? "Nam" : "Nữ") : ""}</Text><Text style={[styles.cell, styles.cBirth]}>{child ? formatPartialDate({ date: child.birth_date, precision: child.birth_date_precision ?? null }) : ""}</Text><Text style={[styles.cell, styles.cNote]}>{child?.birth_order ? `Con thứ ${child.birth_order}` : ""}</Text></View>)}
        </View>
        <View style={styles.bottomRow}><Text style={styles.bottomLabel}>Ngày, tháng, năm mất:</Text><Text style={styles.halfField}>{death}</Text><Text style={styles.bottomLabel}>Hưởng thọ / Hưởng dương:</Text><Text style={styles.halfFieldLast}>{lifespan ? `${lifespan} tuổi` : ""}</Text></View>
        <View style={styles.row}><Text style={styles.label}>Nơi an táng / Mộ phần hiện nay:</Text><Text style={styles.field}>{person.burial_place ?? ""}</Text></View>
        <Text style={styles.noteTitle}>V. GHI CHÚ / TIỂU SỬ / DẪN ĐỒ KHÁC</Text>
        {Array.from({ length: 8 }, (_, i) => <Text key={i} style={styles.noteLine}>{noteLines[i] ?? " "}</Text>)}
      </Page>;
    })}
  </Document>;
}


/**
 * Trang mở đầu A3 ngang: sơ đồ 5 đời, chỉ vẽ thành viên mang họ Ngô.
 * Quan hệ cha/mẹ được tra trên toàn bộ dữ liệu, nhưng chỉ nối node Ngô;
 * dâu/rể và người khác họ không tạo thành ô riêng trên sơ đồ.
 */
function NgoFiveGenerationTreePage({ data }: { data: ClanBookData }) {
  const personById = new Map(data.persons.map((p) => [p.id, p]));
  const ngoPeople = data.persons.filter((p) => isNgoSurname(p.full_name));
  const ngoIds = new Set(ngoPeople.map((p) => p.id));
  const children = new Map<string, string[]>();

  for (const [childId, familyId] of Object.entries(data.childToFamily)) {
    if (!ngoIds.has(childId)) continue;
    const family = data.families.find((f) => f.id === familyId);
    if (!family) continue;
    const parentId =
      family.husband_id && ngoIds.has(family.husband_id)
        ? family.husband_id
        : family.wife_id && ngoIds.has(family.wife_id)
          ? family.wife_id
          : null;
    if (!parentId) continue;
    const list = children.get(parentId) ?? [];
    if (!list.includes(childId)) list.push(childId);
    children.set(parentId, list);
  }

  const compare = (a: PersonDetail, b: PersonDetail) =>
    (a.birth_order ?? 9999) - (b.birth_order ?? 9999) ||
    (a.birth_date ?? "").localeCompare(b.birth_date ?? "") ||
    a.full_name.localeCompare(b.full_name, "vi");
  for (const ids of children.values()) {
    ids.sort((a, b) => {
      const pa = personById.get(a);
      const pb = personById.get(b);
      return pa && pb ? compare(pa, pb) : 0;
    });
  }

  const hasNgôParent = new Set([...children.values()].flat());
  const rootList = ngoPeople
    .filter((p) => p.is_root || !hasNgôParent.has(p.id))
    .sort(compare);

  // Dàn cây theo từng cụm gia đình: các nhánh con nằm sát nhau bên dưới
  // cha/mẹ; khoảng trống chỉ đặt giữa các nhánh khác nhau để tránh chồng ô.
  const MAX_DEPTH = 5;
  const CARD_W = 64;
  const CARD_H = 110;
  const SIBLING_GAP = 5;
  const FAMILY_GAP = 16;
  const LEVEL_GAP = 30;

  type TreeNode = {
    person: PersonDetail;
    depth: number;
    x: number;
    children: TreeNode[];
    left: number;
    right: number;
    span: number;
    childSlotWidth: number;
  };
  const visited = new Set<string>();
  const build = (person: PersonDetail, depth: number): TreeNode | null => {
    if (visited.has(person.id)) return null;
    visited.add(person.id);
    const childNodes: TreeNode[] = [];
    if (depth < MAX_DEPTH - 1) {
      for (const childId of children.get(person.id) ?? []) {
        const childPerson = personById.get(childId);
        if (!childPerson) continue;
        const childNode = build(childPerson, depth + 1);
        if (childNode) childNodes.push(childNode);
      }
    }
    return {
      person,
      depth,
      x: 0,
      children: childNodes,
      left: 0,
      right: 0,
      span: CARD_W,
      childSlotWidth: CARD_W,
    };
  };

  const tree: TreeNode[] = [];
  for (const root of rootList) {
    const node = build(root, 0);
    if (node) tree.push(node);
  }
  // Bổ sung các nhánh lẻ chưa được nối về gốc do dữ liệu quan hệ thiếu.
  for (const person of ngoPeople.slice().sort(compare)) {
    if (visited.has(person.id)) continue;
    const node = build(person, 0);
    if (node) tree.push(node);
  }

  // BƯỚC 1: tính trước chiều rộng của từng nhánh.
  // Mỗi người con được cấp một "làn" có cùng chiều rộng trong cùng một gia đình,
  // lấy theo nhánh con rộng nhất. Nhờ vậy các con cách đều nhau thay vì bị dồn
  // theo số lượng hậu duệ của từng nhánh như thuật toán xếp lá tuần tự trước đây.
  const measure = (node: TreeNode): number => {
    if (!node.children.length) {
      node.span = CARD_W;
      return node.span;
    }
    const childWidths = node.children.map(measure);
    node.childSlotWidth = Math.max(CARD_W, ...childWidths);
    const gap = node.depth + 1 === MAX_DEPTH - 1 ? 1 : FAMILY_GAP;
    node.span =
      node.children.length * node.childSlotWidth +
      (node.children.length - 1) * gap;
    return node.span;
  };
  tree.forEach(measure);

  // BƯỚC 2: đặt tâm từng nhánh đối xứng quanh cha/mẹ.
  // Cha/mẹ nằm đúng giữa cụm con; mỗi người con có khoảng cách tâm bằng nhau.
  const layout = (node: TreeNode, centerX: number) => {
    node.x = centerX;
    node.left = centerX - node.span / 2;
    node.right = centerX + node.span / 2;
    if (!node.children.length) return;
    const gap = node.depth + 1 === MAX_DEPTH - 1 ? 1 : FAMILY_GAP;
    const step = node.childSlotWidth + gap;
    const firstCenter = centerX - (node.children.length - 1) * step / 2;
    node.children.forEach((child, index) => {
      layout(child, firstCenter + index * step);
    });
  };

  // Căn giữa toàn bộ các cây gốc trên trang, giữ khoảng cách riêng giữa các cây.
  const forestGap = FAMILY_GAP * 2;
  const forestWidth =
    tree.reduce((sum, node) => sum + node.span, 0) +
    Math.max(0, tree.length - 1) * forestGap;
  let forestCursor = -forestWidth / 2;
  for (const root of tree) {
    layout(root, forestCursor + root.span / 2);
    forestCursor += root.span + forestGap;
  }

  const allNodes: TreeNode[] = [];
  const collect = (node: TreeNode) => {
    allNodes.push(node);
    node.children.forEach(collect);
  };
  tree.forEach(collect);

  // Lấy toàn bộ bề ngang thực tế của các ô ở mọi đời để không cắt mất
  // cha mẹ/nhánh trên; SVG sẽ tự thu tỷ lệ để lọt trong khung A3.
  const allLeft = allNodes.length
    ? Math.min(...allNodes.map((node) => node.x - CARD_W / 2))
    : 0;
  const allRight = allNodes.length
    ? Math.max(...allNodes.map((node) => node.x + CARD_W / 2))
    : Math.max(CARD_W, cursor - FAMILY_GAP - SIBLING_GAP);
  // Chừa lề trái để ghi nhãn đời giống sơ đồ gia phả mẫu.
  const LABEL_W = 38;
  const viewLeft = allLeft - LABEL_W;
  const contentW = Math.max(CARD_W, allRight - allLeft) + LABEL_W;
  const contentH = MAX_DEPTH * CARD_H + (MAX_DEPTH - 1) * LEVEL_GAP;
  // A3 ngang trừ padding 30 pt mỗi bên: vùng vẽ xấp xỉ 1130 pt.
  const svgW = 1130;
  const svgH = 660;
  const fit = Math.min(svgW / contentW, svgH / contentH, 1);
  const dateLabel = (p: PersonDetail) => {
    const birth = p.birth_date?.slice(0, 4) ?? "";
    const death = p.death_date?.slice(0, 4) ?? "";
    return birth && death ? `${birth} – ${death}` : birth || (death ? `– ${death}` : "");
  };

  const links: React.ReactNode[] = [];
  const cards: React.ReactNode[] = [];
  // Nhãn đời nằm bên trái từng hàng, giống cách trình bày trong ảnh mẫu.
  for (let depth = 0; depth < MAX_DEPTH; depth++) {
    const rowY = depth * (CARD_H + LEVEL_GAP);
    const labelY = rowY + CARD_H / 2 - 9;
    cards.push(
      <G key={`generation-label-${depth}`}>
        <Rect
          x={allLeft - LABEL_W + 3}
          y={labelY}
          width={27}
          height={18}
          rx={9}
          fill="#FFF9EF"
          stroke="#9A7B4F"
          strokeWidth={0.8}
        />
        <Text
          x={allLeft - LABEL_W + 16.5}
          y={labelY + 12}
          style={{
            fontFamily: PDF_FONT_FAMILY,
            fontSize: 7,
            fill: "#5D4B35",
            textAnchor: "middle",
          }}
        >
          {`Đời ${depth + 1}`}
        </Text>
      </G>,
    );
  }
  const drawNode = (node: TreeNode) => {
    const y = node.depth * (CARD_H + LEVEL_GAP);
    const childY = (node.depth + 1) * (CARD_H + LEVEL_GAP);
    if (node.children.length) {
      // Một trục dọc từ cha tới thanh phân nhánh; mỗi con có một nhánh
      // thẳng riêng xuống giữa mép trên ô của mình, không cắt qua ô khác.
      const busY = y + CARD_H + LEVEL_GAP / 2;
      const firstX = node.children[0].x;
      const lastX = node.children[node.children.length - 1].x;
      links.push(
        <Path
          key={`stem-${node.person.id}`}
          d={`M ${node.x} ${y + CARD_H} V ${busY}`}
          stroke="#8B8178"
          strokeWidth={1}
          fill="none"
        />,
      );
      if (node.children.length > 1) {
        links.push(
          <Path
            key={`bus-${node.person.id}`}
            d={`M ${firstX} ${busY} H ${lastX}`}
            stroke="#8B8178"
            strokeWidth={1}
            fill="none"
          />,
        );
      }
      for (const child of node.children) {
        links.push(
          <Path
            key={`drop-${node.person.id}-${child.person.id}`}
            d={`M ${child.x} ${busY} V ${childY}`}
            stroke="#8B8178"
            strokeWidth={1}
            fill="none"
          />,
        );
      }
    }

    const x = node.x - CARD_W / 2;
    // Mỗi từ nằm trên một dòng riêng; chữ trong từng từ vẫn đọc ngang.
    // Ví dụ: "Ngô" ở trên, "Linh" ở ngay dòng bên dưới.
    const nameWords = node.person.full_name.trim().split(/\s+/).filter(Boolean);
    // Tự tăng cỡ chữ tối đa theo số dòng tên, tránh tên dài tràn xuống ngày sinh/mất.
    const nameFontSize = Math.min(18, 78 / Math.max(nameWords.length, 1) / 1.12 + 6);
    const nameLineHeight = nameFontSize * 1.12;
    const nameTop = y + 17;
    const dateY = y + CARD_H - 8;
    cards.push(
      <G key={node.person.id}>
        <Rect
          x={x}
          y={y}
          width={CARD_W}
          height={CARD_H}
          rx={5}
          fill={node.depth === 0 ? "#F1E4C9" : "#FFFFFF"}
          stroke={node.depth === 0 ? "#8A5A20" : "#806F60"}
          strokeWidth={1}
        />
        {nameWords.map((word, index) => (
          <Text
            key={`${node.person.id}-word-${index}`}
            x={node.x}
            y={nameTop + index * nameLineHeight}
            style={{
              fontFamily: PDF_FONT_FAMILY,
              fontSize: nameFontSize,
              fontWeight: 700,
              fill: "#211A16",
              textAnchor: "middle",
            }}
          >
            {word}
          </Text>
        ))}
        <Text
          x={node.x}
          y={dateY}
          style={{
            fontFamily: PDF_FONT_FAMILY,
            fontSize: 11.5,
            fill: "#655B52",
            textAnchor: "middle",
          }}
        >
          {dateLabel(node.person)}
        </Text>
      </G>,
    );
    node.children.forEach(drawNode);
  };
  tree.forEach(drawNode);

  return (
    <Page size="A3" orientation="landscape" style={{ padding: 30, fontFamily: PDF_FONT_FAMILY, backgroundColor: "#FFFFFF" }}>
      <Text style={{ textAlign: "center", fontSize: 21, fontWeight: 700, marginBottom: 4, color: "#7A2230" }}>
        GIA PHẢ DÒNG HỌ NGÔ
      </Text>
      <Text style={{ textAlign: "center", fontSize: 11, marginBottom: 12, color: "#6F665F" }}>
        SƠ ĐỒ CÂY 5 ĐỜI · Chỉ thể hiện thành viên mang họ Ngô
      </Text>
      <View style={{ alignItems: "center", justifyContent: "center" }}>
        <Svg
          width={Math.max(1, contentW * fit)}
          height={Math.max(1, contentH * fit)}
          viewBox={`${viewLeft} 0 ${contentW} ${contentH}`}
          preserveAspectRatio="xMidYMid meet"
        >
          {links}
          {cards}
        </Svg>
      </View>
    </Page>
  );
}

function push(map: Map<string, string[]>, key: string, value: string) { const arr = map.get(key) ?? []; if (!arr.includes(value)) arr.push(value); map.set(key, arr); }
function unique(values: string[]): string[] { return [...new Set(values)]; }
function compareChildren(a?: PersonDetail, b?: PersonDetail): number { if (!a || !b) return 0; if ((a.birth_order ?? 9999) !== (b.birth_order ?? 9999)) return (a.birth_order ?? 9999) - (b.birth_order ?? 9999); const ad = a.birth_date ?? ""; const bd = b.birth_date ?? ""; return ad.localeCompare(bd); }
function splitNote(value: string): string[] { return value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean).slice(0, 8); }
