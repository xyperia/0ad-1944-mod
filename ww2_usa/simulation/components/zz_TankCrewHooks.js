/**
 * Late-loaded hooks enforcing Tank Crew movement/firing/reload tiers, TankCrew-vs-Engineer repair restrictions,
 * and explosion VFX/sound when vehicles are destroyed. Loads alphabetically after all base simulation components.
 */
{
	// 1. Tank Crew movement gating
	const origAbleToMove = UnitAI.prototype.AbleToMove;
	UnitAI.prototype.AbleToMove = function(cmpUnitMotion)
	{
		const cmpTankCrew = typeof IID_TankCrew != "undefined" && Engine.QueryInterface(this.entity, IID_TankCrew);
		if (cmpTankCrew && !cmpTankCrew.CanMove())
			return false;
		return origAbleToMove.apply(this, arguments);
	};

	// 2. Tank Crew turret aiming gating
	if (typeof VehicleTurret != "undefined")
	{
		const origAimAt = VehicleTurret.prototype.AimAt;
		VehicleTurret.prototype.AimAt = function(target)
		{
			const cmpTankCrew = typeof IID_TankCrew != "undefined" && Engine.QueryInterface(this.entity, IID_TankCrew);
			if (cmpTankCrew && !cmpTankCrew.CanFire())
			{
				this.ResetHeading();
				return;
			}
			return origAimAt.apply(this, arguments);
		};
	}

	// 3. Tank Crew firing gating and reload speed tiers (4 crew = faster, 5 crew = fastest)
	const origCanAttack = Attack.prototype.CanAttack;
	Attack.prototype.CanAttack = function(target, wantedTypes)
	{
		const cmpTankCrew = typeof IID_TankCrew != "undefined" && Engine.QueryInterface(this.entity, IID_TankCrew);
		if (cmpTankCrew && !cmpTankCrew.CanFire())
			return false;
		return origCanAttack.apply(this, arguments);
	};

	const origPerformAttack = Attack.prototype.PerformAttack;
	Attack.prototype.PerformAttack = function(type, target)
	{
		const cmpTankCrew = typeof IID_TankCrew != "undefined" && Engine.QueryInterface(this.entity, IID_TankCrew);
		if (cmpTankCrew && !cmpTankCrew.CanFire())
			return;
		return origPerformAttack.apply(this, arguments);
	};

	const origGetRepeatTime = Attack.prototype.GetRepeatTime;
	Attack.prototype.GetRepeatTime = function(type)
	{
		let repeat = origGetRepeatTime.apply(this, arguments);
		const cmpTankCrew = typeof IID_TankCrew != "undefined" && Engine.QueryInterface(this.entity, IID_TankCrew);
		if (cmpTankCrew)
			repeat = Math.max(100, Math.round(repeat * cmpTankCrew.GetReloadMultiplier()));
		return repeat;
	};

	// 4. Repair restrictions:
	//    - Tank Crew repairs only land vehicles (tanks, halftracks, trucks, jeeps, guns), never buildings/foundations.
	//    - Combat Engineers cannot repair Tanks.
	const origCanRepair = Builder.prototype.CanRepair;
	Builder.prototype.CanRepair = function(target)
	{
		if (!origCanRepair.apply(this, arguments))
			return false;

		const cmpBuilderId = Engine.QueryInterface(this.entity, IID_Identity);
		const cmpTargetId = Engine.QueryInterface(target, IID_Identity);
		const isTankCrew = cmpBuilderId && cmpBuilderId.HasClass("TankCrew");
		if (isTankCrew)
		{
			if (QueryMiragedInterface(target, IID_Foundation) || !cmpTargetId)
				return false;
			const classes = cmpTargetId.GetClassesList();
			if (classes.indexOf("Structure") != -1 || classes.indexOf("Ship") != -1)
				return false;
			return classes.indexOf("Vehicle") != -1 || classes.indexOf("Artillery") != -1 || classes.indexOf("Siege") != -1;
		}
		if ((cmpTargetId && cmpTargetId.HasClass("Tank")) || (typeof IID_TankCrew != "undefined" && Engine.QueryInterface(target, IID_TankCrew)))
			return false;
		return true;
	};

	// 5. Vehicle death explosion visuals and sound
	const origHandleDeath = Health.prototype.HandleDeath;
	Health.prototype.HandleDeath = function()
	{
		const cmpVehicleExplosion = typeof IID_VehicleExplosion != "undefined" && Engine.QueryInterface(this.entity, IID_VehicleExplosion);
		if (cmpVehicleExplosion)
		{
			const cmpPosition = Engine.QueryInterface(this.entity, IID_Position);
			if (cmpPosition && cmpPosition.IsInWorld())
			{
				const pos = cmpPosition.GetPosition();
				const cmpTimer = Engine.QueryInterface(SYSTEM_ENTITY, IID_Timer);
				for (const spec of [
					{ template: "special/vehicle_explosion_fx", lifetime: 1100 },
					{ template: "special/vehicle_explosion_smoke_fx", lifetime: 2800 }
				])
				{
					const fx = Engine.AddEntity(spec.template);
					if (fx != INVALID_ENTITY)
					{
						cmpTimer.SetTimeout(SYSTEM_ENTITY, IID_RadioBarrageImpact, "RemoveEntity", spec.lifetime, fx);
						const cmpFxPos = Engine.QueryInterface(fx, IID_Position);
						if (cmpFxPos)
						{
							cmpFxPos.JumpTo(pos.x, pos.z);
							cmpFxPos.SetHeightFixed(pos.y);
							cmpFxPos.MoveOutOfWorld();
							cmpFxPos.MoveTo(pos.x, pos.z);
						}
					}
				}
				const cmpSoundManager = Engine.QueryInterface(SYSTEM_ENTITY, IID_SoundManager);
				if (cmpSoundManager)
					cmpSoundManager.PlaySoundGroupAtPosition("attack/impact/he_explosion_medium.xml", pos);
			}
		}
		return origHandleDeath.apply(this, arguments);
	};
}
