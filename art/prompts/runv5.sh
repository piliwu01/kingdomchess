cd /d/kingdomchess/art/prompts
one() { for t in 1 2 3; do codex exec --skip-git-repo-check -s workspace-write -C "D:/kingdomchess/art" - < $1.txt > $1.log 2>&1 && break; grep -q "usage limit" $1.log || break; sleep 5400; done; echo $1 done; }
export -f one
printf '%s\n' y10 y9 y11 y12 y1 y2 y3 y4 y5 y6 y7 y8 | xargs -P 4 -I{} bash -c 'one {}'
cd ../raw; for n in huangcy stonie menghuo zhurong manbing elephant zhaoold hande hanson sima simason sweeper woodox kongold jiangwei faces12 faces13 props6 icons19 icons20 icons21 scenes10 scenes11; do [ -f $n.png ] || echo MISSING $n; done
