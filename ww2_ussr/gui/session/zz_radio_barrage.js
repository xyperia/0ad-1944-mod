/**
 * Radio Operator "Call Fire Support" skill: a command-panel button that arms a ground target; the next
 * left click on the map sends the "radio-barrage" command (see simulation/components/RadioBarrage.js).
 * "Naval Missile Strike" works the same way with the "naval-strike" command (NavalStrike.js); its button is
 * disabled while the player has no fire-support ship afloat or all of them are reloading.
 * The headquarters' "Shock Trooper Paradrop" button works the same way with the "paradrop" command.
 * The Airstrip's "Bomb mission" and "Gun support" buttons work the same way with the "airstrike" command.
 * Loaded after unit_actions.js (zz_ prefix), so it can extend the action tables.
 */
const ACTION_RADIO_BARRAGE = 7;
const ACTION_NAVAL_STRIKE = 8;
// Airstrip missions (simulation/components/Airstrike.js)
const ACTION_AIRSTRIKE_BOMB = 9;
const ACTION_AIRSTRIKE_GUNS = 10;
// Headquarters paradrop (simulation/components/Paradrop.js)
const ACTION_PARADROP = 11;

function isRadioSpotter(entState)
{
	return !!(entState && entState.identity && entState.identity.classes &&
		entState.identity.classes.indexOf("Spotter") != -1);
}

function installRadioBarrageAction(table)
{
table["radio-barrage"] = {
		"execute": function(position, action, selection, queued, pushFront)
		{
			Engine.PostNetworkCommand({
				"type": "radio-barrage",
				"entities": selection,
				"x": position.x,
				"z": position.z
			});
	
			DrawTargetMarker(position);
			return true;
		},
		"preSelectedActionCheck": function(target, selection)
		{
			if (preSelectedAction != ACTION_RADIO_BARRAGE)
				return false;
	
			const ent = selection.find(e => isRadioSpotter(GetEntityState(e)));
			return ent !== undefined && {
				"type": "radio-barrage",
				"cursor": "action-attack",
				"target": target,
				"firstAbleEntity": ent
			};
		},
		"specificness": 1
	};
}

function isAirstrip(entState)
{
	return !!(entState && entState.airstrike);
}

/** Ground-target action of the airstrip missions: arm with a panel button, then click the map. */
function installAirstrikeAction(table)
{
	table["airstrike"] = {
		"execute": function(position, action, selection, queued, pushFront)
		{
			Engine.PostNetworkCommand({
				"type": "airstrike",
				"entities": selection,
				"mission": action.mission,
				"x": position.x,
				"z": position.z
			});

			DrawTargetMarker(position);
			return true;
		},
		"preSelectedActionCheck": function(target, selection)
		{
			const mission = preSelectedAction == ACTION_AIRSTRIKE_BOMB ? "bomb" :
				preSelectedAction == ACTION_AIRSTRIKE_GUNS ? "guns" : undefined;
			if (!mission)
				return false;

			const ent = selection.find(e => isAirstrip(GetEntityState(e)));
			return ent !== undefined && {
				"type": "airstrike",
				"mission": mission,
				"cursor": "action-attack",
				"target": target,
				"firstAbleEntity": ent
			};
		},
		"specificness": 1
	};
}

function isParadropHQ(entState)
{
	return !!(entState && entState.paradrop);
}

/** Ground-target action of the paradrop: arm with a panel button, then click the map. */
function installParadropAction(table)
{
	table["paradrop"] = {
		"execute": function(position, action, selection, queued, pushFront)
		{
			Engine.PostNetworkCommand({
				"type": "paradrop",
				"entities": selection,
				"x": position.x,
				"z": position.z
			});

			DrawTargetMarker(position);
			return true;
		},
		"preSelectedActionCheck": function(target, selection)
		{
			if (preSelectedAction != ACTION_PARADROP)
				return false;

			const ent = selection.find(e => isParadropHQ(GetEntityState(e)));
			return ent !== undefined && {
				"type": "paradrop",
				"cursor": "action-attack",
				"target": target,
				"firstAbleEntity": ent
			};
		},
		"specificness": 1
	};
}

const g_ParadropCommand = {
	"getInfo": function(entStates)
	{
		const hqs = entStates.filter(isParadropHQ);
		if (!hqs.length)
			return false;

		// The first idle headquarters takes the drop, so the button waits only while every one is busy
		const ready = hqs.find(state => state.paradrop.unlocked && !state.paradrop.airborne && !state.paradrop.remaining);
		const status = (ready || hqs[0]).paradrop;

		let state;
		if (ready)
			state = coloredText(translate("Click, then pick a drop zone on dry land."), "green");
		else if (!status.unlocked)
			state = coloredText(translate("Unlocked by the Division phase."), "red");
		else if (status.airborne)
			state = coloredText(translate("The transport is in the air."), "red");
		else
			state = coloredText(sprintf(translate("Preparing the next transport: ready in %(time)s."), {
				"time": timeToString(status.remaining)
			}), "red");

		return {
			"tooltip": translate("Shock Trooper Paradrop") + "\n" +
				bodyFont(sprintf(translate("A Li-2 transport flies in from the edge of the map and drops %(count)s shock troopers with PPSh-41 submachine guns on the chosen dry land, %(delay)s seconds after the call. Anti-aircraft fire can bring the plane down before the drop."), {
					"count": status.count,
					"delay": Math.round(status.delay / 1000)
				})) + "\n" +
				sprintf(translate("Cost: %(cost)s"), {
					"cost": getEntityCostComponentsTooltipString({ "cost": status.cost }).join("  ")
				}) + "\n" +
				sprintf(translate("Cooldown: %(seconds)s seconds"), { "seconds": Math.round(status.cooldown / 1000) }) + "\n" +
				state,
			"icon": "paradrop.png",
			"enabled": !!ready,
			"countdown": ready || !status.unlocked || status.airborne ? 0 : status.remaining
		};
	},
	"execute": function()
	{
		inputState = INPUT_PRESELECTEDACTION;
		preSelectedAction = ACTION_PARADROP;
	}
};

const g_AirstrikeCommands = {
	"bomb": {
		"name": markForTranslation("Bomb Mission"),
		"icon": "airstrike_bomb.png",
		"description": markForTranslation("Bombers take off from the airstrip and carpet-bomb a target inside your line of sight. The bombs deal massive damage to buildings and troops over a large area."),
		"action": ACTION_AIRSTRIKE_BOMB
	},
	"guns": {
		"name": markForTranslation("Gun Support"),
		"icon": "airstrike_guns.png",
		"description": markForTranslation("Fighters take off from the airstrip and strafe a target inside your line of sight. Lethal to infantry, but only light damage to buildings."),
		"action": ACTION_AIRSTRIKE_GUNS
	}
};

function getAirstrikeInfo(entStates, mission)
{
	const strips = entStates.filter(isAirstrip);
	if (!strips.length)
		return false;

	// The first idle airstrip takes the mission, so the button waits only while every airstrip is busy
	const ready = strips.find(state => !state.airstrike.airborne && !state.airstrike.remaining);
	const status = (ready || strips[0]).airstrike;
	const details = status.missions[mission];
	const command = g_AirstrikeCommands[mission];

	let state;
	if (ready)
		state = coloredText(translate("Click, then pick a target on the map."), "green");
	else if (status.airborne)
		state = coloredText(translate("The flight is in the air."), "red");
	else
		state = coloredText(sprintf(translate("Preparing the next flight: ready in %(time)s."), {
			"time": timeToString(status.remaining)
		}), "red");

	return {
		"tooltip": translate(command.name) + "\n" +
			bodyFont(translate(command.description)) + "\n" +
			sprintf(translate("Flight: %(count)s planes"), { "count": details.count }) + "\n" +
			sprintf(translate("Cost: %(cost)s"), {
				"cost": getEntityCostComponentsTooltipString({ "cost": details.cost }).join("  ")
			}) + "\n" +
			sprintf(translate("Cooldown: %(seconds)s seconds"), { "seconds": Math.round(details.cooldown / 1000) }) + "\n" +
			state,
		"icon": command.icon,
		"enabled": !!ready,
		"countdown": ready || status.airborne ? 0 : status.remaining
	};
}

/** Ground-target action of the naval strike: same flow as the fire support one. */
function installNavalStrikeAction(table)
{
	table["naval-strike"] = {
		"execute": function(position, action, selection, queued, pushFront)
		{
			Engine.PostNetworkCommand({
				"type": "naval-strike",
				"entities": selection,
				"x": position.x,
				"z": position.z
			});

			DrawTargetMarker(position);
			return true;
		},
		"preSelectedActionCheck": function(target, selection)
		{
			if (preSelectedAction != ACTION_NAVAL_STRIKE)
				return false;

			const ent = selection.find(e => isRadioSpotter(GetEntityState(e)));
			return ent !== undefined && {
				"type": "naval-strike",
				"cursor": "action-attack",
				"target": target,
				"firstAbleEntity": ent
			};
		},
		"specificness": 1
	};
}

/**
 * The naval strike button (upgrade panel only, so it does not take one of the six command panel slots).
 * entState.navalStrike = { deployed, ready, remaining } comes from NavalStrike.js.
 */
const g_NavalStrikeCommand = {
	"getInfo": function(entStates)
	{
		const spotter = entStates.find(isRadioSpotter);
		if (!spotter)
			return false;

		const status = Object.assign({ "deployed": 0, "ready": 0, "remaining": 0, "cost": {}, "cooldown": 0, "delay": 0 },
			spotter.navalStrike);
		let state;
		if (!status.deployed)
			state = coloredText(translate("Unavailable: no fire-support ship deployed."), "red");
		else if (!status.ready)
			state = coloredText(sprintf(translate("Every fire-support ship is reloading: ready in %(time)s."), {
				"time": timeToString(status.remaining)
			}), "red");
		else
			state = sprintf(translatePlural("%(count)s fire-support ship ready to fire.", "%(count)s fire-support ships ready to fire.", status.ready), {
				"count": status.ready
			});

		return {
			"tooltip": translate("Naval Fire Support") + "\n" +
				bodyFont(sprintf(translate("Radio a fire-support ship to bombard a target inside the operator's line of sight. The salvo lands %(delay)s seconds after the call and deals massive damage over a large area."), {
					"delay": Math.round(status.delay / 1000)
				})) + "\n" +
				sprintf(translate("Cost: %(cost)s"), {
					"cost": getEntityCostComponentsTooltipString({ "cost": status.cost || {} }).join("  ")
				}) + "\n" +
				sprintf(translate("Reload: %(minutes)s minutes per ship"), { "minutes": +((status.cooldown || 0) / 60000).toFixed(2) }) + "\n" +
				state,
			"icon": "naval_strike.png",
			"enabled": status.ready > 0,
			"countdown": status.ready ? 0 : status.remaining
		};
	},
	"execute": function()
	{
		inputState = INPUT_PRESELECTEDACTION;
		preSelectedAction = ACTION_NAVAL_STRIKE;
	}
};

/**
 * Destroyer anti-tank shell resupply (simulation/components/AmmoSupply.js): entState.ammoSupply =
 * { ammo, max, consumes, resupplyRemaining, resupplyTime, cost }.
 */
const g_ResupplyCommand = {
	"getInfo": function(entStates)
	{
		const ships = entStates.filter(state => state && state.ammoSupply);
		const status = ships[0].ammoSupply;
		const resupplying = ships.find(state => state.ammoSupply.resupplyRemaining > 0);
		const canResupply = ships.some(state => !state.ammoSupply.resupplyRemaining && state.ammoSupply.ammo < state.ammoSupply.max);

		let state;
		if (resupplying)
			state = coloredText(sprintf(translate("Resupplying: ready in %(time)s."), {
				"time": timeToString(resupplying.ammoSupply.resupplyRemaining)
			}), "orange");
		else if (!canResupply)
			state = translate("Anti-tank shells are full.");
		else
			state = coloredText(translate("Click to resupply."), "green");

		return {
			"tooltip": translate("Resupply Anti-Tank Shells") + "\n" +
				bodyFont(sprintf(translate("Refills the 3-inch gun to %(max)s shells in %(seconds)s seconds. The gun cannot fire while resupplying; the .50 cal machine gun never runs out."), {
					"max": status.max,
					"seconds": Math.round(status.resupplyTime / 1000)
				})) + "\n" +
				sprintf(translate("Shells: %(ammo)s / %(max)s"), { "ammo": status.ammo, "max": status.max }) + "\n" +
				sprintf(translate("Cost: %(cost)s"), {
					"cost": getEntityCostComponentsTooltipString({ "cost": status.cost }).join("  ")
				}) + "\n" + state,
			"icon": "resupply_ammo.png",
			"enabled": canResupply,
			"caption": resupplying ? timeToString(resupplying.ammoSupply.resupplyRemaining) : String(status.ammo)
		};
	},
	"execute": function(entStates)
	{
		Engine.PostNetworkCommand({
			"type": "resupply-ammo",
			"entities": entStates.filter(state => state && state.ammoSupply).map(state => state.id)
		});
	}
};

function installRadioBarrageCommand(table)
{
const command = {
		"getInfo": function(entStates)
		{
			const spotters = entStates.filter(isRadioSpotter);
			if (!spotters.length)
				return false;

			// The first ready operator takes the mission, so the button waits only while every operator reloads
			const remaining = Math.min(...spotters.map(state => state.radioBarrage ? state.radioBarrage.remaining : 0));
			const info = (spotters.find(state => state.radioBarrage) || {}).radioBarrage ||
				{ "cost": {}, "cooldown": 0, "delay": 0, "duration": 0 };
			return {
				"tooltip": translate("Call Fire Support") + "\n" +
				bodyFont(sprintf(translate("Pick a target inside the operator's line of sight. After %(delay)s seconds, rockets rain on the area for %(duration)s seconds. The operator must survive until the barrage ends."), {
					"delay": Math.round(info.delay / 1000),
					"duration": Math.round(info.duration / 1000)
				})) + "\n" +
				sprintf(translate("Cost: %(cost)s"), {
					"cost": getEntityCostComponentsTooltipString({ "cost": info.cost }).join("  ")
				}) + "\n" +
				sprintf(translate("Cooldown: %(seconds)s seconds"), { "seconds": Math.round(info.cooldown / 1000) }) +
				(remaining ? "\n" + coloredText(sprintf(translate("Reloading: ready in %(time)s."), {
					"time": timeToString(remaining)
				}), "red") : ""),
			"icon": "radio_barrage.png",
				"enabled": !remaining,
				"countdown": remaining
			};
		},
		"execute": function()
		{
			inputState = INPUT_PRESELECTEDACTION;
			preSelectedAction = ACTION_RADIO_BARRAGE;
		},
		"allowedPlayers": []
	};

	// The command panel shows only the first 6 commands and infantry already have 6 of their own,
	// so put the fire support button first.
	const others = Object.assign({}, table);
	for (const name in others)
		delete table[name];
	table["radio-barrage"] = command;
	Object.assign(table, others);
}

/**
 * Mods' script directories are loaded in no guaranteed order, so this file may run before unit_actions.js has created
 * the tables. Install immediately when they exist, otherwise as soon as the game script assigns them.
 */
function whenGlobalDefined(name, callback)
{
	if (typeof globalThis[name] != "undefined")
	{
		callback(globalThis[name]);
		return;
	}

	let value;
	Object.defineProperty(globalThis, name, {
		"configurable": true,
		"enumerable": true,
		"get": () => value,
		"set": v => {
			Object.defineProperty(globalThis, name, { "value": v, "writable": true, "configurable": true, "enumerable": true });
			callback(v);
		}
	});
}

whenGlobalDefined("g_UnitActions", table => {
	installRadioBarrageAction(table);
	installNavalStrikeAction(table);
	installAirstrikeAction(table);
	installParadropAction(table);
	// unit_actions.js sorts the keys right after creating the table; sort again in case it already did
	if (typeof g_UnitActionsSortedKeys != "undefined")
		g_UnitActionsSortedKeys = Object.keys(table).sort((a, b) => table[a].specificness - table[b].specificness);
});

/**
 * The button lives in the right-hand "Upgrade" panel, where the sergeant promotion button of other units sits,
 * as one extra pseudo-upgrade item for radio operators.
 */
function installRadioBarragePanel(panel)
{
	const getItems = panel.getItems;
	const setupButton = panel.setupButton;

	panel.getItems = function(unitEntStates)
	{
		if (unitEntStates.every(isRadioSpotter))
			// Civs without a fire-support ship (no strikeShip in their operator's template) get no naval strike button
			return unitEntStates.some(state => state.radioBarrage && state.radioBarrage.strikeShip) ?
				[{ "radioBarrage": true }, { "navalStrike": true }] : [{ "radioBarrage": true }];
		if (unitEntStates.every(isParadropHQ))
			return [{ "paradrop": true }].concat(getItems.call(this, unitEntStates) || []);
		if (unitEntStates.every(isAirstrip))
			return [{ "airstrike": "bomb" }, { "airstrike": "guns" }].concat(getItems.call(this, unitEntStates) || []);
		// Ships with limited ammunition (the Destroyer) get a Resupply button after their gun-switch upgrade
		const items = getItems.call(this, unitEntStates) || [];
		if (unitEntStates.some(state => state && state.ammoSupply))
			return items.concat([{ "resupply": true }]);
		return items;
	};

	panel.setupButton = function(data)
	{
		if (data.item.resupply)
		{
			const info = g_ResupplyCommand.getInfo(data.unitEntStates);
			Engine.GetGUIObjectByName("unitUpgradeProgressSlider[" + data.i + "]").hidden = true;
			data.button.enabled = controlsPlayer(data.player) && info.enabled;
			data.button.tooltip = info.tooltip;
			data.button.onPress = () => g_ResupplyCommand.execute(data.unitEntStates);
			data.button.onPressRight = () => {};
			data.button.onPressRightDisabled = () => {};
			data.icon.sprite = (info.enabled ? "" : "grayscale:") + "stretched:session/icons/" + info.icon;
			data.countDisplay.caption = info.caption;
			setPanelObjectPosition(data.button, data.i + getNumberOfRightPanelButtons(), data.rowLength);
			return true;
		}

		if (data.item.paradrop)
		{
			const drop = g_ParadropCommand.getInfo(data.unitEntStates);
			Engine.GetGUIObjectByName("unitUpgradeProgressSlider[" + data.i + "]").hidden = true;
			data.button.enabled = controlsPlayer(data.player) && drop.enabled;
			data.button.tooltip = drop.tooltip;
			data.button.onPress = () => g_ParadropCommand.execute();
			data.button.onPressRight = () => {};
			data.button.onPressRightDisabled = () => {};
			data.icon.sprite = (drop.enabled ? "" : "grayscale:") + "stretched:session/icons/" + drop.icon;
			data.countDisplay.caption = drop.countdown ? timeToString(drop.countdown) : "";
			setPanelObjectPosition(data.button, data.i + getNumberOfRightPanelButtons(), data.rowLength);
			return true;
		}

		if (data.item.airstrike)
		{
			const mission = data.item.airstrike;
			const strike = getAirstrikeInfo(data.unitEntStates, mission);
			Engine.GetGUIObjectByName("unitUpgradeProgressSlider[" + data.i + "]").hidden = true;
			data.button.enabled = controlsPlayer(data.player) && strike.enabled;
			data.button.tooltip = strike.tooltip;
			data.button.onPress = () => {
				inputState = INPUT_PRESELECTEDACTION;
				preSelectedAction = g_AirstrikeCommands[mission].action;
			};
			data.button.onPressRight = () => {};
			data.button.onPressRightDisabled = () => {};
			data.icon.sprite = (strike.enabled ? "" : "grayscale:") + "stretched:session/icons/" + strike.icon;
			data.countDisplay.caption = strike.countdown ? timeToString(strike.countdown) : "";
			setPanelObjectPosition(data.button, data.i + getNumberOfRightPanelButtons(), data.rowLength);
			return true;
		}

		if (data.item.navalStrike)
		{
			const naval = g_NavalStrikeCommand.getInfo(data.unitEntStates);
			Engine.GetGUIObjectByName("unitUpgradeProgressSlider[" + data.i + "]").hidden = true;
			data.button.enabled = controlsPlayer(data.player) && naval.enabled;
			data.button.tooltip = naval.tooltip;
			data.button.onPress = () => g_NavalStrikeCommand.execute();
			data.button.onPressRight = () => {};
			data.button.onPressRightDisabled = () => {};
			data.icon.sprite = (naval.enabled ? "" : "grayscale:") + "stretched:session/icons/" + naval.icon;
			data.countDisplay.caption = naval.countdown ? timeToString(naval.countdown) : "";
			setPanelObjectPosition(data.button, data.i + getNumberOfRightPanelButtons(), data.rowLength);
			return true;
		}

		if (!data.item.radioBarrage)
			return setupButton.call(this, data);

		const info = g_EntityCommands["radio-barrage"].getInfo(data.unitEntStates);
		Engine.GetGUIObjectByName("unitUpgradeProgressSlider[" + data.i + "]").hidden = true;
		data.button.enabled = controlsPlayer(data.player) && info.enabled;
		data.button.tooltip = info.tooltip;
		data.button.onPress = () => g_EntityCommands["radio-barrage"].execute(data.unitEntStates);
		data.button.onPressRight = () => {};
		data.button.onPressRightDisabled = () => {};
		data.icon.sprite = (info.enabled ? "" : "grayscale:") + "stretched:session/icons/" + info.icon;
		data.countDisplay.caption = info.countdown ? timeToString(info.countdown) : "";
		setPanelObjectPosition(data.button, data.i + getNumberOfRightPanelButtons(), data.rowLength);
		return true;
	};
}

whenGlobalDefined("g_SelectionPanels", panels => {
	if (panels.Upgrade)
	{
		installRadioBarragePanel(panels.Upgrade);
		return;
	}

	let value;
	Object.defineProperty(panels, "Upgrade", {
		"configurable": true,
		"enumerable": true,
		"get": () => value,
		"set": v => {
			Object.defineProperty(panels, "Upgrade", { "value": v, "writable": true, "configurable": true, "enumerable": true });
			installRadioBarragePanel(v);
		}
	});
});
whenGlobalDefined("g_EntityCommands", installRadioBarrageCommand);
