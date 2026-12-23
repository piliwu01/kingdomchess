cd /d/kingdomchess/art/prompts
t=$(( $(date -d "today 18:13" +%s) - $(date +%s) )); [ $t -gt 0 ] && sleep $t
run() { printf '%s\n' "$@" | xargs -P 4 -I{} sh -c 'codex exec --skip-git-repo-check -s workspace-write -C "D:/kingdomchess/art" - < {}.txt > {}.log 2>&1; echo {} done $?'; }
run x9 x10 x1b x6 x7
run x8 x11
cd ../raw; for n in dummy guanold lvmeng luxun liuold faces10 faces11 props5 ground6 icons16 icons17 icons18 scenes8 scenes9; do [ -f $n.png ] || echo MISSING $n; done
