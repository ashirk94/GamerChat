// Generates the illustrated demo profile pictures (one SVG per seed user).
// Run with: node server/demo/avatars/build.mjs
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

const users = {
	karim: { skin: "#c68f62", shade: "#b27a4f", hair: "#1c1612", style: "short", beard: true, shirt: "#1f8a8a", bg: ["#1d3b53", "#2a5d7c"], lips: "#9b5a4a" },
	camila: { skin: "#d7a579", shade: "#c28f64", hair: "#33201a", style: "wavy", shirt: "#e0713a", bg: ["#5a2d4b", "#8e4a68"], lips: "#b5584f" },
	jiwoo: { skin: "#f1d2ae", shade: "#e2bd95", hair: "#16131a", style: "bob", shirt: "#7d5bc2", bg: ["#27304f", "#46568a"], lips: "#c46a6a" },
	arjun: { skin: "#a8734a", shade: "#935f3a", hair: "#15110f", style: "short", glasses: true, shirt: "#3b6fd1", bg: ["#3a2f1f", "#6b5632"], lips: "#7e4638" },
	imani: { skin: "#6e452f", shade: "#5c3825", hair: "#120d0b", style: "curly", shirt: "#e5b32f", bg: ["#2b4a3a", "#3f7a5b"], lips: "#7a3b36" },
	connor: { skin: "#f2cdb0", shade: "#e2b698", hair: "#7a5233", style: "short", stubble: true, shirt: "#4d6b4a", bg: ["#3c3f4d", "#5d6277"], lips: "#c0766b" },
	hannah: { skin: "#f6d9c6", shade: "#e8c1aa", hair: "#e0b867", style: "long", shirt: "#c24a56", bg: ["#2e4b63", "#5b8cae"], lips: "#cf6b72" }
};

function curls(cx, cy, rx, ry, r, from, to, step) {
	const out = [];
	for (let a = from; a <= to; a += step) {
		const rad = (a * Math.PI) / 180;
		out.push(`<circle cx="${(cx + Math.cos(rad) * rx).toFixed(1)}" cy="${(cy - Math.sin(rad) * ry).toFixed(1)}" r="${r}"/>`);
	}
	return out.join("");
}

function avatar(name, u) {
	const back = {
		short: "",
		bob: `<path d="M68 112 C62 54 96 38 128 38 C160 38 194 54 188 112 L190 170 C172 176 170 160 170 148 L86 148 C86 160 84 176 66 170 Z" fill="${u.hair}"/>`,
		long: `<path d="M64 112 C58 50 96 34 128 34 C160 34 198 50 192 112 C196 150 198 192 210 222 L46 222 C58 192 60 150 64 112 Z" fill="${u.hair}"/>`,
		wavy: `<g fill="${u.hair}"><path d="M64 112 C58 50 96 34 128 34 C160 34 198 50 192 112 C196 150 198 188 206 206 L50 206 C58 188 60 150 64 112 Z"/><circle cx="62" cy="204" r="16"/><circle cx="84" cy="212" r="15"/><circle cx="172" cy="212" r="15"/><circle cx="194" cy="204" r="16"/></g>`,
		curly: `<g fill="${u.hair}">${curls(128, 100, 66, 62, 27, 0, 180, 18)}<circle cx="60" cy="150" r="24"/><circle cx="196" cy="150" r="24"/><circle cx="66" cy="178" r="20"/><circle cx="190" cy="178" r="20"/></g>`
	}[u.style];

	const front = {
		short: `<path d="M77 112 C72 58 100 42 128 42 C158 42 184 58 179 112 C174 88 160 74 128 74 C98 74 82 88 77 112 Z" fill="${u.hair}"/>`,
		bob: `<path d="M74 112 C68 50 188 50 182 112 L176 100 C150 94 106 94 80 100 Z" fill="${u.hair}"/>`,
		long: `<path d="M77 114 C70 56 102 40 130 40 C160 40 186 58 179 114 C176 92 168 76 150 68 C140 84 112 90 92 86 C84 92 80 102 77 114 Z" fill="${u.hair}"/>`,
		wavy: `<path d="M77 116 C70 56 102 38 130 38 C160 38 186 56 179 116 C176 92 166 74 146 66 C134 82 108 88 90 84 C84 92 80 104 77 116 Z" fill="${u.hair}"/>`,
		curly: `<g fill="${u.hair}">${curls(128, 92, 52, 40, 22, 20, 160, 20)}</g>`
	}[u.style];

	const beard = u.beard
		? `<path d="M79 120 C80 168 104 184 128 184 C152 184 176 168 177 120 C170 146 154 156 128 156 C102 156 86 146 79 120 Z" fill="${u.hair}"/><path d="M110 150 C120 145 136 145 146 150 C140 154 116 154 110 150Z" fill="${u.hair}"/>`
		: "";
	const stubble = u.stubble
		? `<path d="M80 126 C82 168 104 182 128 182 C152 182 174 168 176 126 C170 150 152 158 128 158 C104 158 86 150 80 126 Z" fill="${u.hair}" opacity="0.28"/>`
		: "";
	const glasses = u.glasses
		? `<g fill="none" stroke="#1d1b24" stroke-width="3.5"><circle cx="107" cy="120" r="16"/><circle cx="149" cy="120" r="16"/><path d="M123 119 H133"/><path d="M91 118 L80 114 M165 118 L176 114"/></g>`
		: "";
	const browY = u.style === "bob" || u.style === "long" || u.style === "wavy" ? 101 : 100;

	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="${name}">
<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${u.bg[0]}"/><stop offset="1" stop-color="${u.bg[1]}"/></linearGradient></defs>
<rect width="256" height="256" fill="url(#bg)"/>
${back}
<rect x="108" y="150" width="40" height="50" rx="12" fill="${u.shade}"/>
<path d="M26 256 C26 208 70 190 128 190 C186 190 230 208 230 256 Z" fill="${u.shirt}"/>
<path d="M104 192 C112 212 144 212 152 192 C146 200 110 200 104 192 Z" fill="${u.shade}"/>
<circle cx="77" cy="122" r="10" fill="${u.skin}"/><circle cx="179" cy="122" r="10" fill="${u.skin}"/>
<ellipse cx="128" cy="116" rx="51" ry="60" fill="${u.skin}"/>
${beard}${stubble}
${front}
<g fill="#241915"><ellipse cx="107" cy="120" rx="5.5" ry="6.5"/><ellipse cx="149" cy="120" rx="5.5" ry="6.5"/></g>
<g fill="#fff"><circle cx="109" cy="118" r="1.8"/><circle cx="151" cy="118" r="1.8"/></g>
<g fill="none" stroke="${u.hair}" stroke-width="4" stroke-linecap="round"><path d="M93 ${browY + 5} Q107 ${browY - 3} 120 ${browY + 4}"/><path d="M136 ${browY + 4} Q149 ${browY - 3} 163 ${browY + 5}"/></g>
${glasses}
<path d="M128 124 C124 136 122 142 128 143 C133 143 132 137 128 124" fill="none" stroke="${u.shade}" stroke-width="3" stroke-linecap="round"/>
<path d="M110 154 Q128 170 146 154" fill="none" stroke="${u.beard ? "#e9c9b8" : u.lips}" stroke-width="5" stroke-linecap="round"/>
</svg>
`;
}

for (const [name, u] of Object.entries(users)) writeFileSync(join(here, `${name}.svg`), avatar(name, u));
console.log(`Wrote ${Object.keys(users).length} avatars to ${here}`);
